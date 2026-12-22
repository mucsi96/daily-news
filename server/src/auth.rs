//! Verifies the platform's access tokens. The gateway signs the user in, but
//! the API still checks every token itself: signature, issuer, audience,
//! expiry, not-before, scope and role. `axum-jwt-auth` fetches, caches and
//! refreshes the issuer's signing keys and validates the token; this module
//! finds the keys through OIDC discovery and checks the scope and role. Who
//! the caller is, is up to the `readers` extractors.

use std::sync::Arc;
use std::time::Duration;

use axum::extract::{FromRef, FromRequestParts};
use axum::http::request::Parts;
use axum_extra::TypedHeader;
use axum_extra::headers::{Authorization, authorization::Bearer};
use axum_jwt_auth::{JwtDecoder, RemoteJwksDecoder};
use jsonwebtoken::{Algorithm, Validation};
use serde::Deserialize;

use crate::error::AppError;

/// Scope the platform's SPA registration grants for this API.
const SCOPE: &str = "api-access";

/// Validates access tokens against the issuer's current signing keys.
#[derive(Clone)]
pub struct Auth {
    decoder: Arc<RemoteJwksDecoder>,
}

#[derive(Debug, thiserror::Error)]
pub enum AuthSetupError {
    #[error("OIDC discovery failed: {0}")]
    Discovery(#[from] reqwest::Error),
    #[error("OIDC discovery names issuer {found}, expected {expected}")]
    IssuerMismatch { found: String, expected: String },
    #[error("fetching the signing keys failed: {0}")]
    Keys(#[from] axum_jwt_auth::Error),
}

#[derive(Deserialize)]
struct Discovery {
    issuer: String,
    jwks_uri: String,
}

/// What the server reads from a valid access token.
#[derive(Deserialize)]
pub struct Claims {
    /// The caller, stable for this API's app registration.
    pub sub: String,
    #[serde(default)]
    scp: String,
    #[serde(default)]
    roles: Vec<String>,
}

impl Claims {
    pub fn has_role(&self, role: &str) -> bool {
        self.roles.iter().any(|granted| granted == role)
    }
}

impl Auth {
    /// Finds the issuer's signing keys and fetches them, so the server only
    /// starts when it can verify tokens. The keys are refreshed in the background.
    pub async fn connect(issuer: &str, audience: &str) -> Result<Self, AuthSetupError> {
        let client = reqwest::Client::builder()
            .timeout(Duration::from_secs(10))
            .redirect(reqwest::redirect::Policy::none())
            .build()?;
        let discovery: Discovery = client
            .get(format!("{issuer}/.well-known/openid-configuration"))
            .send()
            .await?
            .error_for_status()?
            .json()
            .await?;
        if discovery.issuer != issuer {
            return Err(AuthSetupError::IssuerMismatch {
                found: discovery.issuer,
                expected: issuer.to_owned(),
            });
        }

        let mut validation = Validation::new(Algorithm::RS256);
        validation.set_issuer(&[issuer]);
        validation.set_audience(&[audience]);
        validation.validate_nbf = true;
        let decoder = RemoteJwksDecoder::builder()
            .jwks_url(discovery.jwks_uri)
            .validation(validation)
            .client(client)
            .build()?;
        // The refresh task runs for the life of the process, so its
        // cancellation token is not kept.
        decoder.initialize().await?;
        Ok(Self {
            decoder: Arc::new(decoder),
        })
    }

    /// The token's claims, only for a valid token that has the API scope and
    /// `role`.
    async fn authorize(&self, token: &str, role: &str) -> Result<Claims, AppError> {
        let claims = JwtDecoder::<Claims>::decode(self.decoder.as_ref(), token)
            .await
            .map_err(|_| AppError::Unauthorized)?
            .claims;
        let has_scope = claims.scp.split_whitespace().any(|scope| scope == SCOPE);
        if has_scope && claims.has_role(role) {
            Ok(claims)
        } else {
            Err(AppError::Forbidden)
        }
    }
}

/// Checks the request's bearer token for `role` and returns its claims.
pub async fn authorize_request<S>(
    parts: &mut Parts,
    state: &S,
    role: &str,
) -> Result<Claims, AppError>
where
    Auth: FromRef<S>,
    S: Send + Sync,
{
    let TypedHeader(Authorization(bearer)) =
        TypedHeader::<Authorization<Bearer>>::from_request_parts(parts, state)
            .await
            .map_err(|_| AppError::Unauthorized)?;
    Auth::from_ref(state).authorize(bearer.token(), role).await
}
