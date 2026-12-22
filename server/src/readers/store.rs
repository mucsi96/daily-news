use diesel::dsl::now;
use diesel::{ExpressionMethods, OptionalExtension, QueryDsl, QueryResult};
use diesel_async::{AsyncConnection, AsyncPgConnection, RunQueryDsl};

use crate::schema::daily_news::readers;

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

/// The reader registered first, whose edition the schedule makes until it
/// makes one for every reader.
pub async fn first(conn: &mut AsyncPgConnection) -> QueryResult<Option<i64>> {
    readers::table
        .select(readers::id)
        .order(readers::id)
        .first(conn)
        .await
        .optional()
}
