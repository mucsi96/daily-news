//! Makes each day's edition on its own at the configured time in Zurich.

mod plan;

use std::time::Duration;

use jiff::Timestamp;
use jiff::civil::Date;

pub use plan::{InvalidSchedule, Schedule};

use crate::db::DbPool;
use crate::editions::{self, Status};
use crate::error::AppError;
use crate::generation::{self, OpenAi};
use plan::Action;

/// How long to wait before deciding again after the database could not be
/// asked about today's edition.
const RECHECK: Duration = Duration::from_secs(60);

/// Runs for the server's lifetime (or returns at once for a manual
/// schedule). Each decision is `plan::next_action`; this only gathers its
/// inputs, sleeps and starts the edition.
pub async fn run(schedule: Schedule, pool: DbPool, openai: OpenAi) {
    // When the schedule started the edition of `tried_on`; a new day starts
    // with none.
    let mut tried_on = None;
    let mut tried = Vec::new();
    loop {
        let now = match editions::now() {
            Ok(now) => now,
            Err(error) => {
                tracing::error!(%error, "the schedule cannot tell the time");
                return;
            }
        };
        let date = now.date();
        let today = match today_status(&pool, date).await {
            Ok(today) => today,
            Err(error) => {
                tracing::warn!(%error, %date, "the schedule cannot read today's edition");
                tokio::time::sleep(RECHECK).await;
                continue;
            }
        };
        if tried_on != Some(date) {
            tried_on = Some(date);
            tried.clear();
        }
        match plan::next_action(&now, schedule, today, &tried) {
            Action::Start => {
                tried.push(now.timestamp());
                tracing::info!(%date, "the schedule starts today's edition");
                if let Err(error) = generation::run(date, &pool, &openai).await {
                    tracing::error!(%error, %date, "the scheduled edition could not start");
                }
            }
            Action::WaitUntil(at) => tokio::time::sleep(until(at)).await,
            Action::Stop => {
                tracing::info!("editions are only made by hand");
                return;
            }
        }
    }
}

async fn today_status(pool: &DbPool, date: Date) -> Result<Option<Status>, AppError> {
    let mut conn = pool.get().await?;
    Ok(editions::status_on(&mut conn, date).await?)
}

/// The time left until `at`, or none when it has passed.
fn until(at: Timestamp) -> Duration {
    Timestamp::now()
        .duration_until(at)
        .try_into()
        .unwrap_or(Duration::ZERO)
}
