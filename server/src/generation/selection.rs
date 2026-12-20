//! Which researched stories the paper prints, and which one leads. Pure: the
//! research comes in, the edition to store comes out.

use std::cmp::Reverse;
use std::collections::HashSet;

use jiff::ToSpan;
use jiff::civil::Date;

use super::citations::plain;
use super::url;
use crate::editions::Section;

/// What one model request found for a section: the stories it wrote and the
/// addresses its web search really returned.
#[derive(Clone, Debug)]
pub struct Research {
    pub stories: Vec<Candidate>,
    pub found: Vec<String>,
}

/// A story as the model wrote it, before the paper's rules are applied.
#[derive(Clone, Debug, PartialEq)]
pub struct Candidate {
    pub headline: String,
    pub deck: Option<String>,
    pub paragraphs: Vec<String>,
    /// How uplifting the model found it, 1 to 5.
    pub rating: i16,
    pub sources: Vec<Source>,
}

#[derive(Clone, Debug, PartialEq)]
pub struct Source {
    pub publication: String,
    pub title: String,
    pub url: String,
    pub published_on: Option<Date>,
}

/// What to store for an edition.
#[derive(Debug, PartialEq)]
pub enum Outcome {
    /// The kept stories, each in its section and position.
    Publish(Vec<Placed>),
    /// No regional story was kept.
    Fail,
}

#[derive(Debug, PartialEq)]
pub struct Placed {
    pub section: Section,
    pub position: i32,
    pub is_lead: bool,
    pub story: Candidate,
}

/// Days back from the edition's date a region's news may come from.
pub fn recency_window_days(region: Section) -> i64 {
    match region {
        Section::Birmensdorf => 14,
        Section::Zurich => 7,
        _ => 3,
    }
}

/// What earlier editions already told, for the repeat rules.
#[derive(Debug, Default)]
pub struct History {
    /// Source addresses of the regional stories published in the 30 days
    /// before the edition.
    pub regional_sources: Vec<String>,
}

/// Keeps at most two stories per region that follow the paper's source,
/// length, recency and repeat rules for the edition on `date`, and makes the
/// highest rated one the lead.
pub fn select(date: Date, mut research: Vec<(Section, Research)>, history: &History) -> Outcome {
    let told_before = normalized(&history.regional_sources);
    research.sort_by_key(|(section, _)| *section);
    let kept: Vec<(Section, usize, Candidate)> = research
        .into_iter()
        .flat_map(|(section, research)| {
            let found = normalized(&research.found);
            let earliest = date.saturating_sub(recency_window_days(section).days());
            let told_before = &told_before;
            research
                .stories
                .into_iter()
                .filter(move |story| {
                    has_newspaper_lengths(story)
                        && has_found_sources(story, &found)
                        && is_recent(story, earliest)
                        && !is_told_before(story, told_before)
                })
                .take(STORIES_PER_REGION)
                .enumerate()
                .map(move |(position, story)| (section, position, story))
        })
        .collect();

    // The first of the highest rated, so a tie goes to the earlier section.
    let lead = kept
        .iter()
        .enumerate()
        .max_by_key(|(index, (_, _, story))| (story.rating, Reverse(*index)))
        .map(|(index, _)| index);
    let Some(lead) = lead else {
        return Outcome::Fail;
    };
    Outcome::Publish(
        kept.into_iter()
            .enumerate()
            .map(|(index, (section, position, story))| Placed {
                section,
                // At most STORIES_PER_REGION, so it always fits.
                position: position as i32,
                is_lead: index == lead,
                story,
            })
            .collect(),
    )
}

const STORIES_PER_REGION: usize = 2;

fn has_newspaper_lengths(story: &Candidate) -> bool {
    let words: usize = story
        .paragraphs
        .iter()
        .map(|paragraph| plain(paragraph).split_whitespace().count())
        .sum();
    (1..=5).contains(&story.rating)
        && !story.headline.trim().is_empty()
        && story.headline.chars().count() <= 90
        && story
            .deck
            .as_ref()
            .is_none_or(|deck| deck.chars().count() <= 140)
        && (1..=4).contains(&story.paragraphs.len())
        && story
            .paragraphs
            .iter()
            .all(|paragraph| !paragraph.trim().is_empty())
        && words <= 180
}

/// One to four complete sources, each one an address the search returned.
fn has_found_sources(story: &Candidate, found: &HashSet<String>) -> bool {
    (1..=4).contains(&story.sources.len())
        && story.sources.iter().all(|source| {
            !source.publication.trim().is_empty()
                && !source.title.trim().is_empty()
                && source.published_on.is_some()
                && url::normalize(&source.url).is_some_and(|address| found.contains(&address))
        })
}

fn normalized(addresses: &[String]) -> HashSet<String> {
    addresses
        .iter()
        .filter_map(|address| url::normalize(address))
        .collect()
}

/// The newest source was published on or after `earliest`.
fn is_recent(story: &Candidate, earliest: Date) -> bool {
    story
        .sources
        .iter()
        .filter_map(|source| source.published_on)
        .max()
        .is_some_and(|newest| newest >= earliest)
}

/// Any of its sources is one an earlier story already used.
fn is_told_before(story: &Candidate, told_before: &HashSet<String>) -> bool {
    story
        .sources
        .iter()
        .filter_map(|source| url::normalize(&source.url))
        .any(|address| told_before.contains(&address))
}

#[cfg(test)]
mod tests {
    use jiff::civil::date;

    use super::*;

    const EDITION: Date = date(2026, 12, 21);

    /// The edition for 2026-12-21 with no earlier editions.
    fn select_today(research: Vec<(Section, Research)>) -> Outcome {
        select(EDITION, research, &History::default())
    }

    fn source(url: &str) -> Source {
        Source {
            publication: "Limmattaler Zeitung".to_owned(),
            title: "Advent concert".to_owned(),
            url: url.to_owned(),
            published_on: Some(date(2026, 12, 20)),
        }
    }

    fn story(headline: &str) -> Candidate {
        Candidate {
            headline: headline.to_owned(),
            deck: Some("Two hundred singers joined in".to_owned()),
            paragraphs: vec!["The church was full on Sunday evening.".to_owned()],
            rating: 3,
            sources: vec![source(&format!(
                "https://example.ch/{}",
                headline.to_lowercase().replace(' ', "-")
            ))],
        }
    }

    /// Research whose web search returned every source its stories cite.
    fn found_all(stories: Vec<Candidate>) -> Research {
        let found = stories
            .iter()
            .flat_map(|story| story.sources.iter().map(|source| source.url.clone()))
            .collect();
        Research { stories, found }
    }

    fn words(count: usize) -> String {
        vec!["word"; count].join(" ")
    }

    fn published(outcome: Outcome) -> Vec<Placed> {
        match outcome {
            Outcome::Publish(placed) => placed,
            Outcome::Fail => Vec::new(),
        }
    }

    fn kept_headlines(outcome: Outcome) -> Vec<(Section, String)> {
        published(outcome)
            .into_iter()
            .map(|placed| (placed.section, placed.story.headline))
            .collect()
    }

    #[test]
    fn keeps_only_stories_that_follow_the_rules() {
        let with = |change: fn(&mut Candidate)| {
            let mut candidate = story("Village choir fills the church");
            change(&mut candidate);
            candidate
        };
        let cases: Vec<(&str, Candidate, bool)> = vec![
            ("a story that follows every rule", with(|_| {}), true),
            ("no sources", with(|s| s.sources.clear()), false),
            (
                "four sources",
                with(|s| {
                    s.sources = (1..=4)
                        .map(|n| source(&format!("https://example.ch/{n}")))
                        .collect()
                }),
                true,
            ),
            (
                "five sources",
                with(|s| {
                    s.sources = (1..=5)
                        .map(|n| source(&format!("https://example.ch/{n}")))
                        .collect()
                }),
                false,
            ),
            (
                "a source without a publication date",
                with(|s| s.sources[0].published_on = None),
                false,
            ),
            (
                "a source without a publication",
                with(|s| s.sources[0].publication = " ".to_owned()),
                false,
            ),
            (
                "a source without a title",
                with(|s| s.sources[0].title = String::new()),
                false,
            ),
            (
                "a source that is not a web page",
                with(|s| s.sources[0].url = "mailto:choir@example.ch".to_owned()),
                false,
            ),
            (
                "a 90-character headline",
                with(|s| s.headline = "h".repeat(90)),
                true,
            ),
            (
                "a 91-character headline",
                with(|s| s.headline = "h".repeat(91)),
                false,
            ),
            (
                "90 characters counted, not bytes",
                with(|s| s.headline = "ő".repeat(90)),
                true,
            ),
            (
                "a blank headline",
                with(|s| s.headline = "  ".to_owned()),
                false,
            ),
            ("no deck", with(|s| s.deck = None), true),
            (
                "a 140-character deck",
                with(|s| s.deck = Some("d".repeat(140))),
                true,
            ),
            (
                "a 141-character deck",
                with(|s| s.deck = Some("d".repeat(141))),
                false,
            ),
            ("no paragraphs", with(|s| s.paragraphs.clear()), false),
            (
                "four paragraphs",
                with(|s| s.paragraphs = vec![words(10); 4]),
                true,
            ),
            (
                "five paragraphs",
                with(|s| s.paragraphs = vec![words(10); 5]),
                false,
            ),
            (
                "a blank paragraph",
                with(|s| s.paragraphs.push(" ".to_owned())),
                false,
            ),
            (
                "a 180-word body",
                with(|s| s.paragraphs = vec![words(90), words(90)]),
                true,
            ),
            (
                "a 180-word body with a citation",
                with(|s| {
                    s.paragraphs = vec![
                        words(90),
                        format!("{} ([site.ch](https://site.ch/a/long/address))", words(90)),
                    ]
                }),
                true,
            ),
            (
                "a 181-word body",
                with(|s| s.paragraphs = vec![words(90), words(91)]),
                false,
            ),
            ("a rating of 1", with(|s| s.rating = 1), true),
            ("a rating of 5", with(|s| s.rating = 5), true),
            ("a rating of 0", with(|s| s.rating = 0), false),
            ("a rating of 6", with(|s| s.rating = 6), false),
        ];

        let outcomes: Vec<(&str, bool)> = cases
            .iter()
            .map(|(name, candidate, _)| {
                let research = found_all(vec![candidate.clone()]);
                let kept = !published(select_today(vec![(Section::Zurich, research)])).is_empty();
                (*name, kept)
            })
            .collect();
        let expected: Vec<(&str, bool)> =
            cases.iter().map(|(name, _, kept)| (*name, *kept)).collect();
        assert_eq!(outcomes, expected);
    }

    #[test]
    fn drops_a_story_citing_an_address_the_search_did_not_return() {
        let mut invented = story("Invented story");
        invented
            .sources
            .push(source("https://example.ch/never-searched"));
        let real = story("Real story");
        let research = Research {
            found: vec![invented.sources[0].url.clone(), real.sources[0].url.clone()],
            stories: vec![invented, real],
        };

        assert_eq!(
            kept_headlines(select_today(vec![(Section::Zurich, research)])),
            [(Section::Zurich, "Real story".to_owned())]
        );
    }

    #[test]
    fn a_source_found_under_another_form_of_its_address_is_kept() {
        let mut candidate = story("Village choir fills the church");
        candidate.sources = vec![
            source("https://Example.ch/choir/"),
            source("https://example.ch/concert#program"),
        ];
        let research = Research {
            stories: vec![candidate],
            found: vec![
                "https://example.ch/choir?utm_source=openai".to_owned(),
                "https://example.ch/concert".to_owned(),
            ],
        };

        assert_eq!(
            kept_headlines(select_today(vec![(Section::Birmensdorf, research)])),
            [(
                Section::Birmensdorf,
                "Village choir fills the church".to_owned()
            )]
        );
    }

    #[test]
    fn a_source_found_by_another_request_is_not_enough() {
        let zurich = story("Lake swimmers greet the winter sun");
        let hungary = Research {
            stories: vec![story("Budapest opens a rooftop garden")],
            found: zurich.sources.iter().map(|s| s.url.clone()).collect(),
        };

        assert_eq!(
            select_today(vec![
                (Section::Hungary, hungary),
                (
                    Section::Zurich,
                    Research {
                        stories: vec![zurich],
                        found: vec![]
                    }
                ),
            ]),
            Outcome::Fail
        );
    }

    #[test]
    fn keeps_the_first_two_good_stories_of_a_region() {
        let mut overlong = story("Overlong");
        overlong.paragraphs = vec![words(400)];
        let research = found_all(vec![
            story("First"),
            overlong,
            story("Second"),
            story("Third"),
        ]);

        assert_eq!(
            kept_headlines(select_today(vec![(Section::Europe, research)])),
            [
                (Section::Europe, "First".to_owned()),
                (Section::Europe, "Second".to_owned())
            ]
        );
    }

    #[test]
    fn places_stories_in_section_order_with_positions_and_one_lead() {
        let rated = |headline: &str, rating| Candidate {
            rating,
            ..story(headline)
        };

        let placed = published(select_today(vec![
            (Section::Ukraine, found_all(vec![rated("Kyiv", 5)])),
            (
                Section::Birmensdorf,
                found_all(vec![rated("Choir", 3), rated("Fair", 2)]),
            ),
            (Section::Hungary, found_all(vec![rated("Budapest", 5)])),
        ]));

        let summary: Vec<(Section, i32, bool, &str)> = placed
            .iter()
            .map(|p| (p.section, p.position, p.is_lead, p.story.headline.as_str()))
            .collect();
        assert_eq!(
            summary,
            [
                (Section::Birmensdorf, 0, false, "Choir"),
                (Section::Birmensdorf, 1, false, "Fair"),
                (Section::Hungary, 0, true, "Budapest"),
                (Section::Ukraine, 0, false, "Kyiv"),
            ]
        );
    }

    #[test]
    fn a_tie_for_the_lead_goes_to_the_first_story_in_paper_order() {
        let rated = |headline: &str, rating| Candidate {
            rating,
            ..story(headline)
        };

        let leads: Vec<String> = published(select_today(vec![(
            Section::Zurich,
            found_all(vec![rated("Tram", 4), rated("Lake", 4)]),
        )]))
        .into_iter()
        .filter(|placed| placed.is_lead)
        .map(|placed| placed.story.headline)
        .collect();
        assert_eq!(leads, ["Tram"]);
    }

    #[test]
    fn keeps_a_story_whose_newest_source_is_in_its_regions_window() {
        let published_on = |region, published_on| {
            let mut candidate = story("Village choir fills the church");
            candidate.sources[0].published_on = Some(published_on);
            !published(select_today(vec![(region, found_all(vec![candidate]))])).is_empty()
        };
        let cases = [
            (Section::Birmensdorf, date(2026, 12, 7), true),
            (Section::Birmensdorf, date(2026, 12, 6), false),
            (Section::Zurich, date(2026, 12, 14), true),
            (Section::Zurich, date(2026, 12, 13), false),
            (Section::Switzerland, date(2026, 12, 18), true),
            (Section::Switzerland, date(2026, 12, 17), false),
            (Section::Europe, date(2026, 12, 18), true),
            (Section::Europe, date(2026, 12, 17), false),
            (Section::World, date(2026, 12, 18), true),
            (Section::World, date(2026, 12, 17), false),
            (Section::Hungary, date(2026, 12, 18), true),
            (Section::Hungary, date(2026, 12, 17), false),
            (Section::Ukraine, date(2026, 12, 18), true),
            (Section::Ukraine, date(2026, 12, 17), false),
            (Section::Europe, EDITION, true),
        ];

        let outcomes: Vec<(Section, Date, bool)> = cases
            .iter()
            .map(|&(region, day, _)| (region, day, published_on(region, day)))
            .collect();
        assert_eq!(outcomes, cases);
    }

    #[test]
    fn the_newest_source_decides_whether_a_story_is_recent() {
        let mut candidate = story("Night trains return to the Alps");
        let mut background = source("https://example.ch/night-train-history");
        background.published_on = Some(date(2025, 3, 1));
        candidate.sources.insert(0, background);

        assert_eq!(
            kept_headlines(select_today(vec![(
                Section::Europe,
                found_all(vec![candidate])
            )])),
            [(
                Section::Europe,
                "Night trains return to the Alps".to_owned()
            )]
        );
    }

    #[test]
    fn drops_a_story_with_a_source_an_earlier_regional_story_used() {
        let mut repeated = story("Choir sings again");
        repeated.sources.push(source("https://Example.ch/choir/"));
        let research = found_all(vec![repeated, story("Fresh story")]);
        let history = History {
            regional_sources: vec!["https://example.ch/choir?utm_medium=email".to_owned()],
        };

        assert_eq!(
            kept_headlines(select(
                EDITION,
                vec![(Section::Birmensdorf, research)],
                &history
            )),
            [(Section::Birmensdorf, "Fresh story".to_owned())]
        );
    }

    #[test]
    fn fails_when_no_story_is_kept() {
        let mut without_sources = story("Without sources");
        without_sources.sources.clear();

        assert_eq!(select_today(vec![]), Outcome::Fail);
        assert_eq!(
            select_today(vec![(Section::Hungary, found_all(vec![]))]),
            Outcome::Fail
        );
        assert_eq!(
            select_today(vec![(Section::Hungary, found_all(vec![without_sources]))]),
            Outcome::Fail
        );
    }
}
