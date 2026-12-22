//! Making an edition: researching each region and the day's past with the
//! model's web search, and keeping only the stories the paper's rules allow.

mod citations;
mod openai;
mod prompts;
mod selection;
mod store;
mod url;

use axum::Router;
use axum::extract::State;
use axum::http::StatusCode;
use axum::routing::post;
use futures::future::join_all;
use jiff::civil::Date;

pub use openai::OpenAi;

use crate::AppState;
use crate::db::{DbConn, DbPool};
use crate::editions::{self, Section};
use crate::error::AppError;
use crate::extract::Path;
use crate::readers::{self, Manager, Settings};
use selection::{History, Outcome, Research};

pub fn routes() -> Router<AppState> {
    Router::new().route("/editions/{date}/generate", post(generate))
}

/// Starts the caller's edition of today and answers at once; the front page
/// polls until it is published or failed.
async fn generate(
    Manager(reader): Manager,
    State(pool): State<DbPool>,
    State(openai): State<OpenAi>,
    DbConn(mut conn): DbConn,
    Path(date): Path<Date>,
) -> Result<StatusCode, AppError> {
    // Recency and "On this day" are about the edition's date, and only
    // today's web can be searched.
    if date != editions::today()? {
        return Err(AppError::BadRequest);
    }
    let settings = readers::settings(&mut conn, reader.id).await?;
    let edition_id = store::start(&mut conn, reader.id, date)
        .await?
        .ok_or(AppError::Conflict)?;
    tokio::spawn(make(reader.id, edition_id, date, settings, pool, openai));
    Ok(StatusCode::ACCEPTED)
}

/// Makes the reader's edition for `date` with their current settings and
/// returns once it is published or failed. Does nothing when the reader's edition of that day is already
/// being made or published.
pub async fn run(
    reader_id: i64,
    date: Date,
    pool: &DbPool,
    openai: &OpenAi,
) -> Result<(), AppError> {
    let mut conn = pool.get().await?;
    let settings = readers::settings(&mut conn, reader_id).await?;
    let started = store::start(&mut conn, reader_id, date).await?;
    drop(conn);
    if let Some(edition_id) = started {
        make(
            reader_id,
            edition_id,
            date,
            settings,
            pool.clone(),
            openai.clone(),
        )
        .await;
    }
    Ok(())
}

/// Gives up the editions a stopped server left being made, so they can be
/// made again. Only one server runs, so at startup none is really in progress.
pub async fn fail_interrupted(pool: &DbPool) -> Result<(), AppError> {
    let mut conn = pool.get().await?;
    let failed = store::fail_generating(&mut conn).await?;
    if failed > 0 {
        tracing::warn!(failed, "editions left being made were marked failed");
    }
    Ok(())
}

/// Researches the reader's regions, and the day's past when the reader has it on, at
/// once, applies the paper's rules and stores the result. The edition is
/// already marked as being made, with `settings` as they were when it started.
async fn make(
    reader_id: i64,
    edition_id: i64,
    date: Date,
    settings: Settings,
    pool: DbPool,
    openai: OpenAi,
) {
    let prompts = settings
        .regions
        .iter()
        .map(|&region| prompts::region(region, date, &settings))
        .chain(
            settings
                .on_this_day
                .then(|| prompts::on_this_day(date, &settings)),
        );
    let requests = prompts.map(|prompt| {
        let openai = &openai;
        async move { (prompt.section, openai.research(&prompt).await) }
    });
    let research = join_all(requests)
        .await
        .into_iter()
        .filter_map(|(section, result)| {
            result
                .inspect_err(|error| tracing::warn!(%error, ?section, %date, "research failed"))
                .ok()
                .map(|research| (section, research))
        })
        .collect();

    if let Err(error) = finish(&pool, reader_id, edition_id, date, research).await {
        tracing::error!(%error, %date, "finishing the edition failed");
        // Give it up, so it can be tried again.
        if let Err(error) = save(&pool, reader_id, edition_id, &Outcome::Fail).await {
            tracing::error!(%error, %date, "marking the edition failed failed");
        }
    }
}

/// Applies the paper's rules against what earlier editions told, and stores
/// the result.
async fn finish(
    pool: &DbPool,
    reader_id: i64,
    edition_id: i64,
    date: Date,
    research: Vec<(Section, Research)>,
) -> Result<(), AppError> {
    let mut conn = pool.get().await?;
    let history = History {
        regional_sources: store::regional_sources_before(&mut conn, reader_id, date).await?,
        past_stories: store::past_stories_before(&mut conn, reader_id, date).await?,
    };
    drop(conn);
    let outcome = selection::select(date, research, &history);
    save(pool, reader_id, edition_id, &outcome).await
}

async fn save(
    pool: &DbPool,
    reader_id: i64,
    edition_id: i64,
    outcome: &Outcome,
) -> Result<(), AppError> {
    let mut conn = pool.get().await?;
    match outcome {
        Outcome::Publish(stories) => {
            store::publish(&mut conn, reader_id, edition_id, stories).await?;
            tracing::info!(edition_id, stories = stories.len(), "edition published");
        }
        Outcome::Fail => {
            store::fail(&mut conn, edition_id).await?;
            tracing::info!(edition_id, "edition failed: no story was kept");
        }
    }
    Ok(())
}
