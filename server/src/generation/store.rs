use diesel::dsl::{max, now};
use diesel::{
    ExpressionMethods, Insertable, NullableExpressionMethods, OptionalExtension, QueryDsl,
    QueryResult,
};
use diesel_async::{AsyncConnection, AsyncPgConnection, RunQueryDsl};
use jiff::civil::Date;
use jiff::{Timestamp, ToSpan};

use super::selection::Placed;
use crate::editions::{Section, Status};
use crate::schema::daily_news::{editions, stories, story_sources};

/// Marks the reader's edition for `date` as being made: a new one, or a
/// failed one tried again without its stories. `None` when the reader's
/// edition of that day is already being made or published, which
/// `UNIQUE(reader_id, date)` makes a database fact.
pub async fn start(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    date: Date,
) -> QueryResult<Option<i64>> {
    conn.transaction(async |conn| {
        let created = diesel::insert_into(editions::table)
            .values((
                editions::reader_id.eq(reader_id),
                editions::date.eq(date),
                editions::status.eq(Status::Generating.key()),
            ))
            .on_conflict((editions::reader_id, editions::date))
            .do_nothing()
            .returning(editions::id)
            .get_result::<i64>(conn)
            .await
            .optional()?;
        if created.is_some() {
            return Ok(created);
        }

        let retried = diesel::update(
            editions::table
                .filter(editions::reader_id.eq(reader_id))
                .filter(editions::date.eq(date))
                .filter(editions::status.eq(Status::Failed.key())),
        )
        .set((
            editions::status.eq(Status::Generating.key()),
            editions::started_at.eq(now),
            editions::finished_at.eq(None::<Timestamp>),
        ))
        .returning(editions::id)
        .get_result::<i64>(conn)
        .await
        .optional()?;
        if let Some(id) = retried {
            diesel::delete(stories::table.filter(stories::edition_id.eq(id)))
                .execute(conn)
                .await?;
        }
        Ok(retried)
    })
    .await
}

#[derive(Insertable)]
#[diesel(table_name = stories)]
struct NewStory<'a> {
    edition_id: i64,
    section: &'a str,
    position: i32,
    is_lead: bool,
    rating: i16,
    year: Option<i32>,
    headline: &'a str,
    deck: Option<&'a str>,
    paragraphs: Vec<Option<&'a str>>,
}

#[derive(Insertable)]
#[diesel(table_name = story_sources)]
struct NewSource<'a> {
    story_id: i64,
    position: i32,
    publication: &'a str,
    title: &'a str,
    url: &'a str,
    published_on: Option<Date>,
}

/// Stores the kept stories with their sources and publishes the edition with
/// its reader's next number, all or nothing.
pub async fn publish(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    edition_id: i64,
    placed: &[Placed],
) -> QueryResult<()> {
    conn.transaction(async |conn| {
        for placed in placed {
            let story = &placed.story;
            let story_id = diesel::insert_into(stories::table)
                .values(NewStory {
                    edition_id,
                    section: placed.section.key(),
                    position: placed.position,
                    is_lead: placed.is_lead,
                    rating: story.rating,
                    year: story.year,
                    headline: &story.headline,
                    deck: story.deck.as_deref(),
                    paragraphs: story.paragraphs.iter().map(|p| Some(p.as_str())).collect(),
                })
                .returning(stories::id)
                .get_result::<i64>(conn)
                .await?;
            let sources: Vec<NewSource> = story
                .sources
                .iter()
                .zip(0..)
                .map(|(source, position)| NewSource {
                    story_id,
                    position,
                    publication: &source.publication,
                    title: &source.title,
                    url: &source.url,
                    published_on: source.published_on,
                })
                .collect();
            diesel::insert_into(story_sources::table)
                .values(&sources)
                .execute(conn)
                .await?;
        }

        // Editions are only made for today, so numbers follow dates.
        let latest = editions::table
            .filter(editions::reader_id.eq(reader_id))
            .select(max(editions::number))
            .get_result::<Option<i32>>(conn)
            .await?;
        diesel::update(editions::table.find(edition_id))
            .set((
                editions::status.eq(Status::Published.key()),
                editions::number.eq(latest.unwrap_or(0) + 1),
                editions::finished_at.eq(now),
            ))
            .execute(conn)
            .await?;
        Ok(())
    })
    .await
}

/// Source addresses of the regional stories published in the reader's
/// editions of the 30 days before `date`, which the reader's edition for
/// `date` must not tell again.
pub async fn regional_sources_before(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    date: Date,
) -> QueryResult<Vec<String>> {
    story_sources::table
        .inner_join(stories::table.inner_join(editions::table))
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::status.eq(Status::Published.key()))
        .filter(editions::date.ge(date.saturating_sub(30.days())))
        .filter(editions::date.lt(date))
        .filter(stories::section.ne(Section::OnThisDay.key()))
        .select(story_sources::url)
        .load(conn)
        .await
}

/// The year and each source address of the "On this day" stories published
/// in the reader's editions before `date`, which the reader's edition for
/// `date` must not tell again.
pub async fn past_stories_before(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    date: Date,
) -> QueryResult<Vec<(i32, String)>> {
    story_sources::table
        .inner_join(stories::table.inner_join(editions::table))
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::status.eq(Status::Published.key()))
        .filter(editions::date.lt(date))
        .filter(stories::section.eq(Section::OnThisDay.key()))
        .select((stories::year.assume_not_null(), story_sources::url))
        .load(conn)
        .await
}

/// Gives up every edition still being made, returning how many there were.
/// Their stories are only written on publish, so none are left behind.
pub async fn fail_generating(conn: &mut AsyncPgConnection) -> QueryResult<usize> {
    diesel::update(editions::table.filter(editions::status.eq(Status::Generating.key())))
        .set((
            editions::status.eq(Status::Failed.key()),
            editions::finished_at.eq(now),
        ))
        .execute(conn)
        .await
}

/// Gives the edition up, keeping no stories, so it can be tried again.
pub async fn fail(conn: &mut AsyncPgConnection, edition_id: i64) -> QueryResult<()> {
    conn.transaction(async |conn| {
        diesel::delete(stories::table.filter(stories::edition_id.eq(edition_id)))
            .execute(conn)
            .await?;
        diesel::update(editions::table.find(edition_id))
            .set((
                editions::status.eq(Status::Failed.key()),
                editions::finished_at.eq(now),
            ))
            .execute(conn)
            .await?;
        Ok(())
    })
    .await
}
