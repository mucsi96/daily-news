//! Makes each active reader's edition on its own every day at the
//! configured time in Zurich.

mod plan;

use std::collections::HashMap;
use std::time::Duration;

use jiff::Timestamp;
use jiff::civil::Date;

pub use plan::{InvalidSchedule, Schedule};

use crate::db::DbPool;
use crate::editions::{self, Status};
use crate::error::AppError;
use crate::generation::{self, OpenAi};
use crate::readers;
use plan::ReaderDay;

/// How long to wait before deciding again after the database could not be
/// asked about today's edition.
const RECHECK: Duration = Duration::from_secs(60);

/// Runs for the server's lifetime (or returns at once for a manual
/// schedule). Each round is `plan::next_round`; this only gathers its
/// inputs, makes the due readers' editions one after another and sleeps.
pub async fn run(schedule: Schedule, pool: DbPool, openai: OpenAi) {
    // When the schedule started each reader's edition of `tried_on`; a new
    // day starts with none.
    let mut tried_on = None;
    let mut tried: HashMap<i64, Vec<Timestamp>> = HashMap::new();
    loop {
        let now = match editions::now() {
            Ok(now) => now,
            Err(error) => {
                tracing::error!(%error, "the schedule cannot tell the time");
                return;
            }
        };
        let date = now.date();
        let readers = match readers_on(&pool, date).await {
            Ok(readers) => readers,
            Err(error) => {
                tracing::warn!(%error, %date, "the schedule cannot read today's editions");
                tokio::time::sleep(RECHECK).await;
                continue;
            }
        };
        if tried_on != Some(date) {
            tried_on = Some(date);
            tried.clear();
        }
        let days: Vec<ReaderDay> = readers
            .iter()
            .map(|&(id, last_seen_at, today)| ReaderDay {
                id,
                last_seen_at,
                today,
                tried: tried.get(&id).map_or(&[], Vec::as_slice),
            })
            .collect();
        let round = plan::next_round(&now, schedule, &days);
        if round.start.is_empty() {
            match round.wake_at {
                Some(at) => tokio::time::sleep(until(at)).await,
                None => {
                    tracing::info!("editions are only made by hand");
                    return;
                }
            }
            continue;
        }
        // One at a time, so one reader's research is in flight at once. A
        // failed edition is decided on again in the next round.
        for reader_id in round.start {
            tried.entry(reader_id).or_default().push(Timestamp::now());
            tracing::info!(%date, reader_id, "the schedule starts today's edition");
            if let Err(error) = generation::run(reader_id, date, &pool, &openai).await {
                tracing::error!(%error, %date, reader_id, "the scheduled edition could not start");
            }
        }
    }
}

/// The claimed readers, when they last used the paper and the state of
/// their edition for `date`.
async fn readers_on(
    pool: &DbPool,
    date: Date,
) -> Result<Vec<(i64, Timestamp, Option<Status>)>, AppError> {
    let mut conn = pool.get().await?;
    Ok(readers::claimed_on(&mut conn, date).await?)
}

/// The time left until `at`, or none when it has passed.
fn until(at: Timestamp) -> Duration {
    Timestamp::now()
        .duration_until(at)
        .try_into()
        .unwrap_or(Duration::ZERO)
}
