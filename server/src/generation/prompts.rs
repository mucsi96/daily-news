//! What the paper asks the model, reviewed like code. The limits here repeat
//! the rules `selection` enforces, so the model aims for stories that are kept.

use jiff::ToSpan;
use jiff::civil::Date;
use serde_json::{Value, json};

use super::selection::recency_window_days;
use crate::editions::Section;

/// One research request for a section.
pub struct Prompt {
    pub section: Section,
    pub instructions: &'static str,
    pub input: String,
    pub location: Option<Location>,
}

/// Where the web search should search from, for local news.
pub struct Location {
    /// ISO 3166-1 alpha-2.
    pub country: &'static str,
    pub region: Option<&'static str>,
    pub city: Option<&'static str>,
}

const INSTRUCTIONS: &str = "\
You research and write Daily News, a personal morning newspaper of good news, in plain, natural Hungarian.

Rules:
- Use only facts from this request's web search results. Never add a fact, name, number or quote that your sources do not contain.
- Every fact in a story must come from a page listed in that story's sources, so list every page you used.
- When sources disagree on a fact, leave it out or say \"about\". Keep each claim as narrow as its source: do not widen what one event or group did to a whole place.
- Give events their dates in Hungarian form, such as \"december 16-án\", never a weekday, \"tegnap\" or \"a múlt héten\".
- Choose inspiring, motivating or funny news: people helping each other, discoveries, achievements, openings, celebrations and curiosities. Skip politics, crime, war, accidents and disasters, unless the story is about help or recovery.
- Write every story in Hungarian, even when its sources are in another language. Write it as a Hungarian journalist would, not as a translation: use the Hungarian names of places where they exist, such as Zürich, Svájc or Bécs.
- Headline: at most 90 characters. Deck: one sentence of at most 140 characters, or null. Body: 1 to 4 short paragraphs, at most 180 words in all.
- Write the headline and deck as plain text, with no links, citations or Markdown. In paragraphs, cite only pages listed in the story's sources.
- Sources: 1 to 4 per story, each a page your web search returned, with the publication's name, the page's title, its exact URL and the date it was published (YYYY-MM-DD).
- Rating: how uplifting the story is, from 1 (a little) to 5 (very).
- Write for the reader of a morning paper. Never mention that you are an AI or how you researched.
- When nothing fits these rules, return no stories.";

/// The request for a region's section of the edition for `date`.
pub fn region(region: Section, date: Date) -> Prompt {
    let (place, location) = match region {
        Section::Birmensdorf => (
            "Birmensdorf, a village in the canton of Zurich, Switzerland",
            Some(Location {
                country: "CH",
                region: Some("Zurich"),
                city: Some("Birmensdorf"),
            }),
        ),
        Section::Zurich => (
            "the city and canton of Zurich, Switzerland",
            Some(Location {
                country: "CH",
                region: Some("Zurich"),
                city: Some("Zurich"),
            }),
        ),
        Section::Switzerland => ("Switzerland", Some(country("CH"))),
        Section::Europe => ("Europe", None),
        Section::World => ("anywhere in the world, for the paper's World section", None),
        Section::Hungary => ("Hungary", Some(country("HU"))),
        Section::Ukraine => ("Ukraine", Some(country("UA"))),
        Section::OnThisDay => unreachable!("On this day is not a region"),
    };
    let days = recency_window_days(region);
    let since = date.saturating_sub(days.days());
    Prompt {
        section: region,
        instructions: INSTRUCTIONS,
        input: format!(
            "Today is {date}. Find at most two inspiring, motivating or funny news stories \
             from {place}, published in the last {days} days (on or after {since}), \
             and write them for today's edition."
        ),
        location,
    }
}

/// The request for the "On this day" stories of the edition for `date`.
pub fn on_this_day(date: Date) -> Prompt {
    let day = date.strftime("%-d %B");
    let year = date.year();
    Prompt {
        section: Section::OnThisDay,
        instructions: INSTRUCTIONS,
        input: format!(
            "Today is {date}. Find at most three interesting, inspiring or funny events \
             that happened on {day} in an earlier year, before {year}, \
             and write them for today's \"On this day\" column. \
             Give each story the year its event happened. Its sources may be of any age."
        ),
        location: None,
    }
}

fn country(code: &'static str) -> Location {
    Location {
        country: code,
        region: None,
        city: None,
    }
}

/// The structured output a request for `section` asks for: stories from the
/// past also have the year they happened. Strict mode needs every property
/// listed as required, so an optional one is nullable instead.
pub fn stories_schema(section: Section) -> Value {
    let mut schema = json!({
        "type": "object",
        "additionalProperties": false,
        "required": ["stories"],
        "properties": {
            "stories": {
                "type": "array",
                "items": {
                    "type": "object",
                    "additionalProperties": false,
                    "required": ["headline", "deck", "paragraphs", "rating", "sources"],
                    "properties": {
                        "headline": { "type": "string", "description": "At most 90 characters." },
                        "deck": {
                            "type": ["string", "null"],
                            "description": "One sentence under the headline, at most 140 characters."
                        },
                        "paragraphs": {
                            "type": "array",
                            "items": { "type": "string" },
                            "description": "1 to 4 paragraphs, at most 180 words in all."
                        },
                        "rating": {
                            "type": "integer",
                            "description": "How uplifting the story is, from 1 (a little) to 5 (very)."
                        },
                        "sources": {
                            "type": "array",
                            "description": "1 to 4 pages the web search returned.",
                            "items": {
                                "type": "object",
                                "additionalProperties": false,
                                "required": ["publication", "title", "url", "publishedOn"],
                                "properties": {
                                    "publication": { "type": "string" },
                                    "title": { "type": "string" },
                                    "url": { "type": "string" },
                                    "publishedOn": { "type": "string", "description": "YYYY-MM-DD" }
                                }
                            }
                        }
                    }
                }
            }
        }
    });
    if section == Section::OnThisDay {
        let story = &mut schema["properties"]["stories"]["items"];
        story["required"]
            .as_array_mut()
            .expect("required is a list")
            .push(json!("year"));
        story["properties"]["year"] = json!({
            "type": "integer",
            "description": "The year the event happened."
        });
    }
    schema
}
