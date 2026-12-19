use axum::Router;
use axum::extract::FromRef;

use crate::db::DbPool;

pub mod config;
pub mod db;
pub mod error;
mod health;
pub mod schema;

/// What handlers share. Each field is extracted on its own with `State<T>`.
#[derive(Clone, FromRef)]
pub struct AppState {
    pub pool: DbPool,
}

/// Every route. Used by `main` and shared with anything that builds the app.
pub fn app(state: AppState) -> Router {
    Router::new().merge(health::routes()).with_state(state)
}
