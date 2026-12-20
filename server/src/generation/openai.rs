//! OpenAI's Responses API with the web search tool and structured output. Owns
//! the wire types: callers send a `Prompt` and get `Research` back, with the
//! addresses the search really returned, so they never see OpenAI's JSON.

use std::sync::Arc;
use std::time::Duration;

use reqwest::StatusCode;
use serde::{Deserialize, Serialize};
use serde_json::Value;

use super::citations::{cite, plain};
use super::prompts::{Location, Prompt, stories_schema};
use super::selection::{Candidate, Research, Source};
use crate::config::OpenAiConfig;

/// Web search makes a request slow, so it gets far longer than a normal call.
const TIMEOUT: Duration = Duration::from_secs(120);

/// A rate limit or a hiccup often clears within moments.
const RETRY_PAUSE: Duration = Duration::from_secs(2);

/// One shared HTTP client for every request to OpenAI.
#[derive(Clone)]
pub struct OpenAi(Arc<Inner>);

struct Inner {
    http: reqwest::Client,
    endpoint: String,
    api_key: String,
    model: &'static str,
}

#[derive(Debug, thiserror::Error)]
pub enum OpenAiError {
    #[error("OpenAI request failed: {0}")]
    Transport(#[from] reqwest::Error),
    #[error("OpenAI answered {0}")]
    Status(StatusCode),
    #[error("OpenAI's answer does not parse: {0}")]
    Answer(#[from] serde_json::Error),
    #[error("OpenAI's answer has no text")]
    NoText,
}

impl OpenAiError {
    /// Any other client error, such as a bad key or request, fails the same way again.
    fn may_pass(&self) -> bool {
        match self {
            Self::Status(status) => {
                status.is_server_error() || *status == StatusCode::TOO_MANY_REQUESTS
            }
            Self::Transport(_) | Self::Answer(_) | Self::NoText => true,
        }
    }
}

impl OpenAi {
    pub fn new(config: &OpenAiConfig) -> reqwest::Result<Self> {
        Ok(Self(Arc::new(Inner {
            http: reqwest::Client::builder().timeout(TIMEOUT).build()?,
            endpoint: format!("{}/v1/responses", config.base_url),
            api_key: config.api_key.clone(),
            model: config.model,
        })))
    }

    /// Runs one research request: the model searches the web and writes
    /// stories. A failure that may pass is tried once more.
    pub async fn research(&self, prompt: &Prompt) -> Result<Research, OpenAiError> {
        match self.research_once(prompt).await {
            Err(error) if error.may_pass() => {
                tracing::warn!(%error, section = prompt.section.key(), "research failed, trying again");
                tokio::time::sleep(RETRY_PAUSE).await;
                self.research_once(prompt).await
            }
            result => result,
        }
    }

    async fn research_once(&self, prompt: &Prompt) -> Result<Research, OpenAiError> {
        let response = self
            .0
            .http
            .post(&self.0.endpoint)
            .bearer_auth(&self.0.api_key)
            .json(&request(self.0.model, prompt))
            .send()
            .await?;
        let status = response.status();
        if !status.is_success() {
            return Err(OpenAiError::Status(status));
        }
        research(serde_json::from_slice(&response.bytes().await?)?)
    }
}

#[derive(Serialize)]
struct CreateResponse<'a> {
    model: &'a str,
    instructions: &'a str,
    input: &'a str,
    tools: [WebSearch<'a>; 1],
    /// Search must run, or no story could have a source.
    tool_choice: &'static str,
    include: [&'static str; 1],
    metadata: Metadata,
    /// The answer is used once, so OpenAI need not keep it.
    store: bool,
    text: TextConfig,
}

#[derive(Serialize)]
struct WebSearch<'a> {
    r#type: &'static str,
    #[serde(skip_serializing_if = "Option::is_none")]
    user_location: Option<UserLocation<'a>>,
}

#[derive(Serialize)]
struct UserLocation<'a> {
    r#type: &'static str,
    country: &'a str,
    #[serde(skip_serializing_if = "Option::is_none")]
    region: Option<&'a str>,
    #[serde(skip_serializing_if = "Option::is_none")]
    city: Option<&'a str>,
}

#[derive(Serialize)]
struct Metadata {
    section: &'static str,
}

#[derive(Serialize)]
struct TextConfig {
    format: Format,
}

#[derive(Serialize)]
struct Format {
    r#type: &'static str,
    name: &'static str,
    strict: bool,
    schema: Value,
}

fn request<'a>(model: &'a str, prompt: &'a Prompt) -> CreateResponse<'a> {
    CreateResponse {
        model,
        instructions: prompt.instructions,
        input: &prompt.input,
        tools: [WebSearch {
            r#type: "web_search",
            user_location: prompt.location.as_ref().map(user_location),
        }],
        tool_choice: "required",
        include: ["web_search_call.action.sources"],
        metadata: Metadata {
            section: prompt.section.key(),
        },
        store: false,
        text: TextConfig {
            format: Format {
                r#type: "json_schema",
                name: "stories",
                strict: true,
                schema: stories_schema(prompt.section),
            },
        },
    }
}

fn user_location(location: &Location) -> UserLocation<'_> {
    UserLocation {
        r#type: "approximate",
        country: location.country,
        region: location.region,
        city: location.city,
    }
}

/// Only the fields the paper needs; anything else OpenAI adds is ignored.
#[derive(Deserialize)]
struct ResponseBody {
    output: Vec<OutputItem>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum OutputItem {
    WebSearchCall {
        action: Option<SearchAction>,
    },
    Message {
        content: Vec<Content>,
    },
    #[serde(other)]
    Other,
}

/// A search lists the pages it found; opening a page names that page.
#[derive(Deserialize)]
struct SearchAction {
    #[serde(default)]
    sources: Vec<SearchSource>,
    url: Option<String>,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum SearchSource {
    Url {
        url: String,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Content {
    OutputText {
        text: String,
        #[serde(default)]
        annotations: Vec<Annotation>,
    },
    #[serde(other)]
    Other,
}

#[derive(Deserialize)]
#[serde(tag = "type", rename_all = "snake_case")]
enum Annotation {
    UrlCitation {
        url: String,
    },
    #[serde(other)]
    Other,
}

/// The structured output, as `stories_schema` describes it.
#[derive(Deserialize)]
struct Answer {
    stories: Vec<AnswerStory>,
}

#[derive(Deserialize)]
struct AnswerStory {
    headline: String,
    deck: Option<String>,
    paragraphs: Vec<String>,
    rating: i64,
    /// Only the "On this day" schema asks for it.
    #[serde(default)]
    year: Option<i32>,
    sources: Vec<AnswerSource>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct AnswerSource {
    publication: String,
    title: String,
    url: String,
    published_on: String,
}

/// The stories from the answer's text, and every address the search returned
/// or the text cites.
fn research(body: ResponseBody) -> Result<Research, OpenAiError> {
    let mut found = Vec::new();
    let mut text = None;
    for item in body.output {
        match item {
            OutputItem::WebSearchCall {
                action: Some(action),
            } => found.extend(action.addresses()),
            OutputItem::Message { content } => {
                for part in content {
                    if let Content::OutputText {
                        text: part_text,
                        annotations,
                    } = part
                    {
                        found.extend(annotations.into_iter().filter_map(Annotation::cited));
                        // The structured answer is the last text the model writes.
                        text = Some(part_text);
                    }
                }
            }
            OutputItem::WebSearchCall { action: None } | OutputItem::Other => {}
        }
    }
    let answer: Answer = serde_json::from_str(&text.ok_or(OpenAiError::NoText)?)?;
    Ok(Research {
        stories: answer.stories.into_iter().map(candidate).collect(),
        found,
    })
}

impl SearchAction {
    fn addresses(self) -> impl Iterator<Item = String> {
        let listed = self.sources.into_iter().filter_map(|source| match source {
            SearchSource::Url { url } => Some(url),
            SearchSource::Other => None,
        });
        self.url.into_iter().chain(listed)
    }
}

impl Annotation {
    fn cited(self) -> Option<String> {
        match self {
            Self::UrlCitation { url } => Some(url),
            Self::Other => None,
        }
    }
}

/// The story as the paper prints it: a plain headline and deck, and paragraphs
/// citing only the story's own sources.
fn candidate(story: AnswerStory) -> Candidate {
    let sources: Vec<Source> = story
        .sources
        .into_iter()
        .map(|source| Source {
            publication: source.publication.trim().to_owned(),
            title: source.title.trim().to_owned(),
            url: source.url.trim().to_owned(),
            published_on: source.published_on.trim().parse().ok(),
        })
        .collect();
    let addresses: Vec<String> = sources.iter().map(|source| source.url.clone()).collect();
    Candidate {
        headline: plain(&story.headline).trim().to_owned(),
        deck: story
            .deck
            .map(|deck| plain(&deck).trim().to_owned())
            .filter(|deck| !deck.is_empty()),
        paragraphs: story
            .paragraphs
            .iter()
            .map(|paragraph| cite(paragraph, &addresses).trim().to_owned())
            .collect(),
        // Out of range is the same as no rating: the rules drop the story.
        rating: i16::try_from(story.rating).unwrap_or(0),
        year: story.year,
        sources,
    }
}
