use std::env;

use url::Url;

/// Settings read at startup. A missing value stops the server.
pub struct Config {
    /// Holds the database password, so it is never logged.
    pub database_url: String,
    /// The access tokens' issuer, which also serves the OIDC discovery document.
    pub oidc_issuer: String,
    /// The API's app registration, the audience of its access tokens.
    pub api_client_id: String,
}

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("environment variable {0} is required")]
    Missing(&'static str),
    #[error("DB_URL must be a postgres:// URL with a host")]
    InvalidDbUrl,
    #[error("OIDC_ISSUER must be an HTTPS URL, or HTTP on localhost")]
    InvalidOidcIssuer,
}

impl Config {
    pub fn from_env() -> Result<Self, ConfigError> {
        Ok(Self {
            database_url: database_url(
                &required("DB_URL")?,
                &required("DB_USERNAME")?,
                &required("DB_PASSWORD")?,
            )?,
            oidc_issuer: oidc_issuer(required("OIDC_ISSUER")?)?,
            api_client_id: required("API_CLIENT_ID")?,
        })
    }
}

fn required(name: &'static str) -> Result<String, ConfigError> {
    env::var(name)
        .ok()
        .filter(|value| !value.is_empty())
        .ok_or(ConfigError::Missing(name))
}

/// Adds the credentials to the URL and selects the app's schema, so that the
/// unqualified names in the migrations and Diesel's migration table land in it.
fn database_url(base: &str, username: &str, password: &str) -> Result<String, ConfigError> {
    let mut url = Url::parse(base)
        .ok()
        .filter(|url| matches!(url.scheme(), "postgres" | "postgresql") && url.has_host())
        .ok_or(ConfigError::InvalidDbUrl)?;
    url.set_username(username)
        .and_then(|()| url.set_password(Some(password)))
        .map_err(|()| ConfigError::InvalidDbUrl)?;
    url.query_pairs_mut()
        .append_pair("options", "-csearch_path=daily_news");
    Ok(url.into())
}

/// Tokens are only trusted from an issuer reached over TLS, except in the test pod.
fn oidc_issuer(issuer: String) -> Result<String, ConfigError> {
    let url = Url::parse(&issuer).map_err(|_| ConfigError::InvalidOidcIssuer)?;
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    match url.scheme() {
        "https" => Ok(issuer),
        "http" if local => Ok(issuer),
        _ => Err(ConfigError::InvalidOidcIssuer),
    }
}
