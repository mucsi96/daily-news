use std::time::Duration;

use axum::extract::{FromRef, FromRequestParts};
use axum::http::request::Parts;
use diesel_async::pooled_connection::AsyncDieselConnectionManager;
use diesel_async::pooled_connection::bb8::{Pool, PooledConnection};
use diesel_async::{AsyncMigrationHarness, AsyncPgConnection};
use diesel_migrations::{EmbeddedMigrations, MigrationHarness, embed_migrations};

use crate::error::AppError;

pub type DbPool = Pool<AsyncPgConnection>;

const MIGRATIONS: EmbeddedMigrations = embed_migrations!();

/// Builds the pool. Connections are opened on first use, and a checkout
/// waits at most the timeout.
pub async fn connect(
    database_url: &str,
) -> Result<DbPool, diesel_async::pooled_connection::PoolError> {
    let manager = AsyncDieselConnectionManager::<AsyncPgConnection>::new(database_url);
    Pool::builder()
        .max_size(5)
        .connection_timeout(Duration::from_secs(5))
        .build(manager)
        .await
}

/// Runs the migrations not applied yet. They are forward-only. Diesel's
/// migration runner is synchronous, so the harness blocks this worker thread
/// while it runs, which is fine once at startup on the multi-threaded runtime.
pub async fn migrate(pool: &DbPool) -> Result<(), AppError> {
    let conn = pool.get_owned().await?;
    AsyncMigrationHarness::new(conn)
        .run_pending_migrations(MIGRATIONS)
        .map(|_| ())
        .map_err(AppError::Internal)
}

/// A pooled connection for one request. Extract it after the role extractor,
/// so an unauthorized request never takes a connection.
pub struct DbConn(pub PooledConnection<'static, AsyncPgConnection>);

impl<S> FromRequestParts<S> for DbConn
where
    DbPool: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(_: &mut Parts, state: &S) -> Result<Self, AppError> {
        Ok(Self(DbPool::from_ref(state).get_owned().await?))
    }
}
