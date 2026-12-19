use axum::Router;
use axum::routing::get;
use diesel_async::RunQueryDsl;

use crate::AppState;
use crate::db::DbConn;
use crate::error::AppError;

pub fn routes() -> Router<AppState> {
    Router::new().route("/healthz", get(healthz))
}

/// The server only listens after the migrations have run, so answering here
/// means they are applied. This checks that the database is still reachable.
async fn healthz(DbConn(mut conn): DbConn) -> Result<(), AppError> {
    diesel::sql_query("SELECT 1").execute(&mut conn).await?;
    Ok(())
}
