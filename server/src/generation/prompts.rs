//! What the paper asks the model, reviewed like code. The limits here repeat
//! the rules `selection` enforces, so the model aims for stories that are kept.

use jiff::ToSpan;
use jiff::civil::Date;
use serde_json::{Value, json};

use super::selection::recency_window_days;
use crate::editions::Section;
use crate::readers::{Settings, Topic};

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

/// The request for a region's section of the edition for `date`, made for a
/// reader with `settings`.
pub fn region(region: Section, date: Date, settings: &Settings) -> Prompt {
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
             and write them for today's edition.{}",
            topics(settings)
        ),
        location,
    }
}

/// The request for the "On this day" stories of the edition for `date`, made
/// for a reader with `settings`.
pub fn on_this_day(date: Date, settings: &Settings) -> Prompt {
    let day = date.strftime("%-d %B");
    let year = date.year();
    Prompt {
        section: Section::OnThisDay,
        instructions: INSTRUCTIONS,
        input: format!(
            "Today is {date}. Find at most three interesting, inspiring or funny events \
             that happened on {day} in an earlier year, before {year}, \
             and write them for today's \"On this day\" column. \
             Give each story the year its event happened. Its sources may be of any age.{}",
            topics(settings)
        ),
        location: None,
    }
}

/// The reader's topic preferences, as sentences to append to a request, each
/// with a leading space. Empty when every topic is neutral, so the request is
/// the same as before topics existed. The names are the Hungarian ones the
/// reader sees.
fn topics(settings: &Settings) -> String {
    let mut sentences = String::new();
    if !settings.preferred.is_empty() {
        sentences.push_str(&format!(
            " The reader especially enjoys stories about these topics: {}. \
             Favour them when they are as good as the others, \
             but keep good stories on other topics too.",
            names(&settings.preferred)
        ));
    }
    if !settings.excluded.is_empty() {
        sentences.push_str(&format!(
            " The reader does not want stories mainly about these topics: {}. \
             Avoid them, and choose one only when nothing else fits.",
            names(&settings.excluded)
        ));
    }
    sentences
}

/// "A", "A and B", "A, B and C".
fn names(topics: &[&Topic]) -> String {
    match topics {
        [] => String::new(),
        [only] => only.name.to_string(),
        [rest @ .., last] => {
            let rest: Vec<&str> = rest.iter().map(|topic| topic.name).collect();
            format!("{} and {}", rest.join(", "), last.name)
        }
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

#[cfg(test)]
mod tests {
    use jiff::civil::date;

    use super::*;
    use crate::readers::TOPICS;

    fn topic(key: &str) -> &'static Topic {
        TOPICS.iter().find(|topic| topic.key == key).unwrap()
    }

    fn settings(preferred: &[&str], excluded: &[&str]) -> Settings {
        Settings {
            regions: vec![Section::Zurich],
            preferred: preferred.iter().map(|key| topic(key)).collect(),
            excluded: excluded.iter().map(|key| topic(key)).collect(),
            on_this_day: true,
        }
    }

    #[test]
    fn names_are_joined() {
        let cases: [(&[&str], &str); 3] = [
            (&["sports"], "Sport"),
            (
                &["technology", "sports"],
                "Informatika és technológia and Sport",
            ),
            (
                &["animals", "technology", "sports"],
                "Állatok, Informatika és technológia and Sport",
            ),
        ];
        for (keys, expected) in cases {
            let topics: Vec<&Topic> = keys.iter().map(|key| topic(key)).collect();
            assert_eq!(names(&topics), expected);
        }
    }

    #[test]
    fn neutral_topics_add_nothing() {
        let neutral = settings(&[], &[]);
        let day = date(2026, 12, 21);

        assert_eq!(topics(&neutral), "");
        assert!(
            region(Section::Zurich, day, &neutral)
                .input
                .ends_with("write them for today's edition.")
        );
        assert!(
            on_this_day(day, &neutral)
                .input
                .ends_with("Its sources may be of any age.")
        );
    }

    #[test]
    fn preferred_topics_are_favoured() {
        assert_eq!(
            topics(&settings(&["technology", "sports"], &[])),
            " The reader especially enjoys stories about these topics: \
             Informatika és technológia and Sport. Favour them when they are as good as \
             the others, but keep good stories on other topics too."
        );
    }

    #[test]
    fn excluded_topics_are_avoided() {
        assert_eq!(
            topics(&settings(&[], &["construction"])),
            " The reader does not want stories mainly about these topics: \
             Építőipar és építészet. Avoid them, and choose one only when nothing else fits."
        );
    }

    #[test]
    fn every_request_has_the_topics() {
        let reader = settings(&["sports"], &["construction"]);
        let day = date(2026, 12, 21);
        let sentences = topics(&reader);

        assert!(sentences.contains("Sport.") && sentences.contains("Építőipar és építészet."));
        assert!(
            region(Section::Ukraine, day, &reader)
                .input
                .ends_with(&sentences)
        );
        assert!(on_this_day(day, &reader).input.ends_with(&sentences));
    }
}
