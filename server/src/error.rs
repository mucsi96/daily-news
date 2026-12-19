use axum::Json;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use diesel_async::pooled_connection::bb8::RunError;
use serde::Serialize;

type Source = Box<dyn std::error::Error + Send + Sync>;

/// Every failure a request can end in. The response never carries the source.
#[derive(Debug, thiserror::Error)]
pub enum AppError {
    #[error("a dependency is unavailable: {0}")]
    Unavailable(Source),
    #[error("internal error: {0}")]
    Internal(Source),
}

/// No connection within the pool's timeout, or the database refused one.
impl From<RunError> for AppError {
    fn from(error: RunError) -> Self {
        Self::Unavailable(error.into())
    }
}

impl From<diesel::result::Error> for AppError {
    fn from(error: diesel::result::Error) -> Self {
        Self::Internal(error.into())
    }
}

#[derive(Serialize)]
struct ErrorBody {
    error: &'static str,
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        let (status, error) = match &self {
            Self::Unavailable(_) => {
                tracing::warn!(error = %self);
                (StatusCode::SERVICE_UNAVAILABLE, "Service unavailable")
            }
            Self::Internal(_) => {
                tracing::error!(error = %self);
                (StatusCode::INTERNAL_SERVER_ERROR, "Internal server error")
            }
        };
        (status, Json(ErrorBody { error })).into_response()
    }
}
