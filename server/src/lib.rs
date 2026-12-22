use axum::Router;
use axum::extract::FromRef;
use tower_sec_fetch::SecFetchLayer;

use crate::auth::Auth;
use crate::db::DbPool;
use crate::generation::OpenAi;

pub mod auth;
pub mod config;
pub mod db;
mod editions;
pub mod error;
mod extract;
pub mod generation;
mod health;
mod readers;
pub mod schedule;
pub mod schema;

/// What handlers share. Each field is extracted on its own with `State<T>`.
#[derive(Clone, FromRef)]
pub struct AppState {
    pub pool: DbPool,
    pub auth: Auth,
    pub openai: OpenAi,
}

/// Every route. Used by `main` and shared with anything that builds the app.
pub fn app(state: AppState) -> Router {
    // Browsers send Fetch Metadata the page cannot forge, so requests another
    // site makes with the user's gateway session are rejected (CSRF).
    let api = Router::new()
        .merge(editions::routes())
        .merge(generation::routes())
        .merge(readers::routes())
        .layer(SecFetchLayer::default());
    Router::new()
        .merge(health::routes())
        .nest("/api", api)
        .with_state(state)
}
