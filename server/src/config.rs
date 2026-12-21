use std::env;

use azure_identity::WorkloadIdentityCredential;
use azure_security_keyvault_secrets::SecretClient;
use url::Url;

use crate::schedule::{InvalidSchedule, Schedule};

/// Settings read at startup. A missing value stops the server.
pub struct Config {
    /// Holds the database password, so it is never logged.
    pub database_url: String,
    /// The access tokens' issuer, which also serves the OIDC discovery document.
    pub oidc_issuer: String,
    /// The API's app registration, the audience of its access tokens.
    pub api_client_id: String,
    pub openai: OpenAiConfig,
    /// When the edition is made on its own: `HH:MM` in Zurich, or `manual`.
    pub schedule: Schedule,
}

/// Where and how the server reaches OpenAI's Responses API.
pub struct OpenAiConfig {
    /// A secret, so it is never logged.
    pub api_key: String,
    /// `https://api.openai.com` in production, the mock in the test pod.
    pub base_url: String,
    pub model: &'static str,
}

/// A current model with web search and structured output. Part of the code, so
/// a change of model is reviewed like a prompt change.
const OPENAI_MODEL: &str = "gpt-6.2-sol";

#[derive(Debug, thiserror::Error)]
pub enum ConfigError {
    #[error("environment variable {0} is required")]
    Missing(&'static str),
    #[error("Key Vault secret {0} is required")]
    MissingSecret(&'static str),
    #[error("reading Key Vault secret {name} failed: {source}")]
    KeyVault {
        name: &'static str,
        source: azure_core::Error,
    },
    #[error("DB_URL must be a postgres:// URL with a host")]
    InvalidDbUrl,
    #[error("OIDC_ISSUER must be an HTTPS URL, or HTTP on localhost")]
    InvalidOidcIssuer,
    #[error("OPENAI_BASE_URL must be an HTTPS URL, or HTTP on localhost")]
    InvalidOpenAiBaseUrl,
    #[error(transparent)]
    InvalidSchedule(#[from] InvalidSchedule),
}

impl Config {
    /// In production `AZURE_KEYVAULT_ENDPOINT` is set and the settings come from
    /// the app's Key Vault through workload identity. Elsewhere (the test pod)
    /// they come from environment variables.
    pub async fn load() -> Result<Self, ConfigError> {
        match optional("AZURE_KEYVAULT_ENDPOINT") {
            Some(endpoint) => Self::from_key_vault(&endpoint).await,
            None => Self::from_env(),
        }
    }

    fn from_env() -> Result<Self, ConfigError> {
        Ok(Self {
            database_url: database_url(
                &required("DB_URL")?,
                &required("DB_USERNAME")?,
                &required("DB_PASSWORD")?,
            )?,
            oidc_issuer: oidc_issuer(required("OIDC_ISSUER")?)?,
            api_client_id: required("API_CLIENT_ID")?,
            openai: OpenAiConfig::new(required("OPENAI_API_KEY")?)?,
            schedule: schedule()?,
        })
    }

    async fn from_key_vault(endpoint: &str) -> Result<Self, ConfigError> {
        let key_vault_error = |source| ConfigError::KeyVault {
            name: "AZURE_KEYVAULT_ENDPOINT",
            source,
        };
        let credential = WorkloadIdentityCredential::new(None).map_err(key_vault_error)?;
        let client = SecretClient::new(endpoint, credential, None).map_err(key_vault_error)?;
        Ok(Self {
            database_url: database_url(
                &secret(&client, "db-url").await?,
                &secret(&client, "db-username").await?,
                &secret(&client, "db-password").await?,
            )?,
            oidc_issuer: oidc_issuer(entra_issuer(&secret(&client, "tenant-id").await?))?,
            api_client_id: secret(&client, "api-client-id").await?,
            openai: OpenAiConfig::new(secret(&client, "openai-api-key").await?)?,
            schedule: schedule()?,
        })
    }
}

impl OpenAiConfig {
    /// The key comes from where the other secrets do; the address is a
    /// deployment setting, so it is always an environment variable.
    fn new(api_key: String) -> Result<Self, ConfigError> {
        let base_url = required("OPENAI_BASE_URL")?;
        if !is_secure_or_local(&base_url) {
            return Err(ConfigError::InvalidOpenAiBaseUrl);
        }
        Ok(Self {
            api_key,
            base_url: base_url.trim_end_matches('/').to_owned(),
            model: OPENAI_MODEL,
        })
    }
}

/// A deployment setting, so always an environment variable.
fn schedule() -> Result<Schedule, ConfigError> {
    Ok(required("EDITION_SCHEDULE")?.parse()?)
}

fn optional(name: &str) -> Option<String> {
    env::var(name).ok().filter(|value| !value.is_empty())
}

fn required(name: &'static str) -> Result<String, ConfigError> {
    optional(name).ok_or(ConfigError::Missing(name))
}

async fn secret(client: &SecretClient, name: &'static str) -> Result<String, ConfigError> {
    let error = |source| ConfigError::KeyVault { name, source };
    client
        .get_secret(name, None)
        .await
        .map_err(error)?
        .into_model()
        .map_err(error)?
        .value
        .filter(|value| !value.trim().is_empty())
        .ok_or(ConfigError::MissingSecret(name))
}

/// The issuer of the v2.0 access tokens Microsoft Entra ID issues for the tenant.
fn entra_issuer(tenant_id: &str) -> String {
    format!("https://login.microsoftonline.com/{tenant_id}/v2.0")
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
    if is_secure_or_local(&issuer) {
        Ok(issuer)
    } else {
        Err(ConfigError::InvalidOidcIssuer)
    }
}

/// HTTPS, or plain HTTP to a service in the same pod (the test pod's mocks).
fn is_secure_or_local(address: &str) -> bool {
    let Ok(url) = Url::parse(address) else {
        return false;
    };
    let local = matches!(url.host_str(), Some("localhost" | "127.0.0.1"));
    match url.scheme() {
        "https" => true,
        "http" => local,
        _ => false,
    }
}
