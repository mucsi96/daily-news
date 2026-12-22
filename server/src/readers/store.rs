use diesel::dsl::now;
use diesel::{
    BoolExpressionMethods, ExpressionMethods, JoinOnDsl, NullableExpressionMethods,
    OptionalExtension, QueryDsl, QueryResult,
};
use diesel_async::{AsyncConnection, AsyncPgConnection, RunQueryDsl};
use jiff::Timestamp;
use jiff::civil::Date;

use super::settings::{Settings, SettingsBody, Topic};
use crate::editions::Status;
use crate::schema::daily_news::{editions, readers};

/// The id of the reader with `subject`, who is seen now. A new subject
/// becomes a new reader, except that a manager takes over the reader holding
/// the editions printed before readers existed, while no one has.
pub async fn register(
    conn: &mut AsyncPgConnection,
    subject: &str,
    may_manage: bool,
) -> QueryResult<i64> {
    conn.transaction(async |conn| {
        let known = diesel::update(readers::table.filter(readers::subject.eq(subject)))
            .set(readers::last_seen_at.eq(now))
            .returning(readers::id)
            .get_result::<i64>(conn)
            .await
            .optional()?;
        if let Some(id) = known {
            return Ok(id);
        }

        if may_manage {
            let claimed = diesel::update(readers::table.filter(readers::subject.is_null()))
                .set((readers::subject.eq(subject), readers::last_seen_at.eq(now)))
                .returning(readers::id)
                .get_result::<i64>(conn)
                .await
                .optional()?;
            if let Some(id) = claimed {
                return Ok(id);
            }
        }

        // A first request running at the same time may insert it first.
        diesel::insert_into(readers::table)
            .values(readers::subject.eq(subject))
            .on_conflict(readers::subject)
            .do_update()
            .set(readers::last_seen_at.eq(now))
            .returning(readers::id)
            .get_result(conn)
            .await
    })
    .await
}

/// The reader's settings.
pub async fn settings(conn: &mut AsyncPgConnection, reader_id: i64) -> QueryResult<Settings> {
    readers::table
        .find(reader_id)
        .select(SETTINGS)
        .get_result(conn)
        .await
        .and_then(stored)
}

/// Replaces the reader's settings and returns them as stored.
pub async fn save_settings(
    conn: &mut AsyncPgConnection,
    reader_id: i64,
    settings: &Settings,
) -> QueryResult<Settings> {
    let keys = |keys: Vec<&'static str>| -> Vec<Option<&'static str>> {
        keys.into_iter().map(Some).collect()
    };
    let topic_keys =
        |topics: &[&'static Topic]| keys(topics.iter().map(|topic| topic.key).collect());
    diesel::update(readers::table.find(reader_id))
        .set((
            readers::regions.eq(keys(
                settings.regions.iter().map(|region| region.key()).collect(),
            )),
            readers::preferred_topics.eq(topic_keys(&settings.preferred)),
            readers::excluded_topics.eq(topic_keys(&settings.excluded)),
            readers::on_this_day.eq(settings.on_this_day),
        ))
        .returning(SETTINGS)
        .get_result(conn)
        .await
        .and_then(stored)
}

/// The columns that hold a reader's settings, as `stored` reads them.
const SETTINGS: (
    readers::regions,
    readers::preferred_topics,
    readers::excluded_topics,
    readers::on_this_day,
) = (
    readers::regions,
    readers::preferred_topics,
    readers::excluded_topics,
    readers::on_this_day,
);

type Keys = Vec<Option<String>>;

/// Settings as a row holds them, which were checked before they were saved.
fn stored(
    (regions, preferred, excluded, on_this_day): (Keys, Keys, Keys, bool),
) -> QueryResult<Settings> {
    Settings::try_from(SettingsBody {
        regions: regions.into_iter().flatten().collect(),
        preferred_topics: preferred.into_iter().flatten().collect(),
        excluded_topics: excluded.into_iter().flatten().collect(),
        on_this_day,
    })
    .map_err(|error| diesel::result::Error::DeserializationError(error.into()))
}

/// Every claimed reader with when they last used the paper and the state of
/// their edition for `date`, in id order. The unclaimed reader holding the
/// editions printed before readers existed is left out.
pub async fn claimed_on(
    conn: &mut AsyncPgConnection,
    date: Date,
) -> QueryResult<Vec<(i64, Timestamp, Option<Status>)>> {
    let rows = readers::table
        .left_join(
            editions::table.on(editions::reader_id
                .eq(readers::id)
                .and(editions::date.eq(date))),
        )
        .filter(readers::subject.is_not_null())
        .select((
            readers::id,
            readers::last_seen_at,
            editions::status.nullable(),
        ))
        .order(readers::id)
        .load::<(i64, Timestamp, Option<String>)>(conn)
        .await?;
    rows.into_iter()
        .map(|(id, last_seen_at, status)| {
            let status = status
                .map(Status::try_from)
                .transpose()
                .map_err(|error| diesel::result::Error::DeserializationError(error.into()))?;
            Ok((id, last_seen_at, status))
        })
        .collect()
}
