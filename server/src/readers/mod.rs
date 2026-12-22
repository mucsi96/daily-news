//! Who is reading. Every edition belongs to one reader, the caller of the
//! token's `sub`, who is registered on their first request.

mod store;

use axum::extract::{FromRef, FromRequestParts};
use axum::http::request::Parts;

use crate::auth::{self, Auth};
use crate::db::{DbConn, DbPool};
use crate::error::AppError;

pub(crate) use store::claimed_on;

/// The caller, who may read their own editions (role `readEditions`).
/// Extracting it also marks them as seen now.
pub struct Reader {
    pub id: i64,
    /// Whether the caller may make editions (role `manageEditions`).
    pub may_manage: bool,
}

impl<S> FromRequestParts<S> for Reader
where
    Auth: FromRef<S>,
    DbPool: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, AppError> {
        // The token is checked before a connection is taken.
        let claims = auth::authorize_request(parts, state, "readEditions").await?;
        let may_manage = claims.has_role("manageEditions");
        let DbConn(mut conn) = DbConn::from_request_parts(parts, state).await?;
        let id = store::register(&mut conn, &claims.sub, may_manage).await?;
        Ok(Self { id, may_manage })
    }
}

/// The caller, who may also make their own editions (role `manageEditions`).
pub struct Manager(pub Reader);

impl<S> FromRequestParts<S> for Manager
where
    Auth: FromRef<S>,
    DbPool: FromRef<S>,
    S: Send + Sync,
{
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &S) -> Result<Self, AppError> {
        let reader = Reader::from_request_parts(parts, state).await?;
        if reader.may_manage {
            Ok(Self(reader))
        } else {
            Err(AppError::Forbidden)
        }
    }
}
