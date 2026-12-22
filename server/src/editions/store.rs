use diesel::dsl::{max, min};
use diesel::pg::Pg;
use diesel::{
    ExpressionMethods, NullableExpressionMethods, OptionalExtension, QueryDsl, QueryResult,
    Queryable, Selectable, SelectableHelper,
};
use diesel_async::{AsyncPgConnection, RunQueryDsl};
use jiff::Timestamp;
use jiff::civil::Date;

use super::view::{self, Edition, Section, Status};
use crate::schema::daily_news::{editions, stories, story_sources};

/// A published edition's own row.
#[derive(Queryable)]
pub struct EditionRecord {
    pub id: i64,
    pub date: Date,
    pub number: i32,
    pub generated_at: Timestamp,
}

#[derive(Queryable, Selectable)]
#[diesel(table_name = stories, check_for_backend(Pg))]
pub struct StoryRecord {
    pub id: i64,
    #[diesel(deserialize_as = String)]
    pub section: Section,
    pub is_lead: bool,
    pub year: Option<i32>,
    pub headline: String,
    pub deck: Option<String>,
    pub paragraphs: Vec<Option<String>>,
}

#[derive(Queryable, Selectable)]
#[diesel(table_name = story_sources, check_for_backend(Pg))]
pub struct SourceRecord {
    pub story_id: i64,
    pub publication: String,
    pub title: String,
    pub url: String,
}

/// The status of the reader's edition for `date`, or `None` when that day
/// has none.
pub async fn status_on(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    date: Date,
) -> QueryResult<Option<Status>> {
    editions::table
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::date.eq(date))
        .select(editions::status)
        .first::<String>(conn)
        .await
        .optional()?
        .map(Status::try_from)
        .transpose()
        .map_err(|error| diesel::result::Error::DeserializationError(error.into()))
}

/// The reader's most recent published edition.
pub async fn latest_published(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
) -> QueryResult<Option<Edition>> {
    let latest = editions::table
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::status.eq(Status::Published.key()))
        .select(max(editions::date))
        .get_result::<Option<Date>>(conn)
        .await?;
    match latest {
        Some(date) => published(conn, reader_id, date).await,
        None => Ok(None),
    }
}

/// The reader's edition for `date`, only once it is published, linked to the
/// reader's previous and next ones.
pub async fn published(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    date: Date,
) -> QueryResult<Option<Edition>> {
    let Some(record) = editions::table
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::date.eq(date))
        .filter(editions::status.eq(Status::Published.key()))
        // A published edition always has both, which the table's checks ensure.
        .select((
            editions::id,
            editions::date,
            editions::number.assume_not_null(),
            editions::finished_at.assume_not_null(),
        ))
        .first::<EditionRecord>(conn)
        .await
        .optional()?
    else {
        return Ok(None);
    };

    let stories = stories::table
        .filter(stories::edition_id.eq(record.id))
        .order(stories::position)
        .select(StoryRecord::as_select())
        .load(conn)
        .await?;
    let story_ids: Vec<i64> = stories.iter().map(|story| story.id).collect();
    let sources = story_sources::table
        .filter(story_sources::story_id.eq_any(story_ids))
        .order(story_sources::position)
        .select(SourceRecord::as_select())
        .load(conn)
        .await?;
    let previous_date = editions::table
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::status.eq(Status::Published.key()))
        .filter(editions::date.lt(date))
        .select(max(editions::date))
        .get_result(conn)
        .await?;
    let next_date = editions::table
        .filter(editions::reader_id.eq(reader_id))
        .filter(editions::status.eq(Status::Published.key()))
        .filter(editions::date.gt(date))
        .select(min(editions::date))
        .get_result(conn)
        .await?;

    Ok(Some(view::edition(
        record,
        stories,
        sources,
        previous_date,
        next_date,
    )))
}
