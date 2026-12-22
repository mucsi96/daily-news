//! Reading the published editions: the latest one with the state of today's,
//! and any one by its date.

mod store;
mod view;

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use jiff::civil::Date;
use jiff::{Timestamp, ZonedDateTime};
use serde::Serialize;

use crate::AppState;
use crate::db::DbConn;
use crate::error::AppError;
use crate::extract::Path;
use crate::readers::Reader;

pub(crate) use store::status_on;
use view::Edition;
pub(crate) use view::{REGIONS, Section, Status};

pub fn routes() -> Router<AppState> {
    Router::new()
        .route("/editions/latest", get(latest))
        .route("/editions/{date}", get(by_date))
}

/// The paper is made for mornings in Zurich, so its day starts there.
const ZONE: &str = "Europe/Zurich";

/// Today's edition, which the front page explains when it isn't readable yet.
#[derive(Serialize)]
struct Today {
    date: Date,
    status: Option<Status>,
}

#[derive(Serialize)]
struct Latest {
    #[serde(flatten)]
    edition: Edition,
    today: Today,
}

#[derive(Serialize)]
struct NoEdition {
    error: &'static str,
    today: Today,
}

async fn latest(reader: Reader, DbConn(mut conn): DbConn) -> Result<Response, AppError> {
    let date = today()?;
    let today = Today {
        date,
        status: store::status_on(&mut conn, reader.id, date).await?,
    };
    Ok(match store::latest_published(&mut conn, reader.id).await? {
        Some(edition) => Json(Latest { edition, today }).into_response(),
        None => (
            StatusCode::NOT_FOUND,
            Json(NoEdition {
                error: "Not found",
                today,
            }),
        )
            .into_response(),
    })
}

async fn by_date(
    reader: Reader,
    DbConn(mut conn): DbConn,
    Path(date): Path<Date>,
) -> Result<Json<Edition>, AppError> {
    store::published(&mut conn, reader.id, date)
        .await?
        .map(Json)
        .ok_or(AppError::NotFound)
}

/// The time in Zurich, where the paper's days and mornings are.
pub(crate) fn now() -> Result<ZonedDateTime, AppError> {
    Timestamp::now()
        .in_tz(ZONE)
        .map_err(|error| AppError::Internal(error.into()))
}

/// Today's date in Zurich, the only day an edition can be made for.
pub(crate) fn today() -> Result<Date, AppError> {
    now().map(|now| now.date())
}
