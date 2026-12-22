//! An edition as the reader gets it: the lead first, then the regional
//! sections in the paper's order, then the stories from the past by year.
//! Only published content: no ratings, no research the edition didn't use.

use std::collections::HashMap;

use jiff::Timestamp;
use jiff::civil::Date;
use serde::Serialize;

use super::store::{EditionRecord, SourceRecord, StoryRecord};

/// The paper's sections, in the order it prints them.
#[derive(Clone, Copy, Debug, PartialEq, Eq, PartialOrd, Ord, Hash)]
pub enum Section {
    Birmensdorf,
    Zurich,
    Switzerland,
    Europe,
    World,
    Hungary,
    Ukraine,
    OnThisDay,
}

pub const REGIONS: [Section; 7] = [
    Section::Birmensdorf,
    Section::Zurich,
    Section::Switzerland,
    Section::Europe,
    Section::World,
    Section::Hungary,
    Section::Ukraine,
];

impl Section {
    /// How the database stores it and the model's requests name it.
    pub fn key(self) -> &'static str {
        match self {
            Self::Birmensdorf => "birmensdorf",
            Self::Zurich => "zurich",
            Self::Switzerland => "switzerland",
            Self::Europe => "europe",
            Self::World => "world",
            Self::Hungary => "hungary",
            Self::Ukraine => "ukraine",
            Self::OnThisDay => "on_this_day",
        }
    }

    /// How the page names it.
    pub fn name(self) -> &'static str {
        match self {
            Self::Birmensdorf => "Birmensdorf",
            Self::Zurich => "Zürich",
            Self::Switzerland => "Svájc",
            Self::Europe => "Európa",
            Self::World => "Világ",
            Self::Hungary => "Magyarország",
            Self::Ukraine => "Ukrajna",
            Self::OnThisDay => "Ezen a napon",
        }
    }
}

#[derive(Debug, thiserror::Error)]
#[error("unknown section {0}")]
pub struct UnknownSection(String);

/// The stored key, as the database's check constraint allows it.
impl TryFrom<String> for Section {
    type Error = UnknownSection;

    fn try_from(key: String) -> Result<Self, Self::Error> {
        REGIONS
            .into_iter()
            .chain([Self::OnThisDay])
            .find(|section| section.key() == key)
            .ok_or(UnknownSection(key))
    }
}

/// Where an edition is: being made, readable, or given up on.
#[derive(Clone, Copy, Debug, Serialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Generating,
    Published,
    Failed,
}

#[derive(Debug, thiserror::Error)]
#[error("unknown edition status {0}")]
pub struct UnknownStatus(String);

impl Status {
    /// How the database stores it.
    pub fn key(self) -> &'static str {
        match self {
            Self::Generating => "generating",
            Self::Published => "published",
            Self::Failed => "failed",
        }
    }
}

/// The stored status, as the database's check constraint allows it.
impl TryFrom<String> for Status {
    type Error = UnknownStatus;

    fn try_from(status: String) -> Result<Self, Self::Error> {
        [Self::Generating, Self::Published, Self::Failed]
            .into_iter()
            .find(|known| known.key() == status)
            .ok_or(UnknownStatus(status))
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Edition {
    date: Date,
    number: i32,
    generated_at: Timestamp,
    lead: Option<Story>,
    sections: Vec<SectionStories>,
    on_this_day: Vec<Story>,
    previous_date: Option<Date>,
    next_date: Option<Date>,
}

#[derive(Serialize)]
struct SectionStories {
    name: &'static str,
    stories: Vec<Story>,
}

#[derive(Serialize)]
struct Story {
    headline: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    deck: Option<String>,
    paragraphs: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    year: Option<i32>,
    sources: Vec<Source>,
}

#[derive(Serialize)]
struct Source {
    publication: String,
    title: String,
    url: String,
}

pub fn edition(
    record: EditionRecord,
    stories: Vec<StoryRecord>,
    sources: Vec<SourceRecord>,
    previous_date: Option<Date>,
    next_date: Option<Date>,
) -> Edition {
    let mut sources_by_story: HashMap<i64, Vec<Source>> = HashMap::new();
    for source in sources {
        sources_by_story
            .entry(source.story_id)
            .or_default()
            .push(Source {
                publication: source.publication,
                title: source.title,
                url: source.url,
            });
    }
    let mut placed: Vec<(Section, bool, Story)> = stories
        .into_iter()
        .map(|record| {
            let story = Story {
                sources: sources_by_story.remove(&record.id).unwrap_or_default(),
                headline: record.headline,
                deck: record.deck,
                // Postgres arrays may hold NULLs; the stored paragraphs never do.
                paragraphs: record.paragraphs.into_iter().flatten().collect(),
                year: record.year,
            };
            (record.section, record.is_lead, story)
        })
        .collect();

    let lead = placed
        .iter()
        .position(|(_, is_lead, _)| *is_lead)
        .map(|index| placed.remove(index).2);
    let mut by_section: HashMap<Section, Vec<Story>> = HashMap::new();
    for (section, _, story) in placed {
        by_section.entry(section).or_default().push(story);
    }
    let sections = REGIONS
        .iter()
        .filter_map(|&section| {
            by_section.remove(&section).map(|stories| SectionStories {
                name: section.name(),
                stories,
            })
        })
        .collect();
    let mut on_this_day = by_section.remove(&Section::OnThisDay).unwrap_or_default();
    on_this_day.sort_by_key(|story| story.year);

    Edition {
        date: record.date,
        number: record.number,
        generated_at: record.generated_at,
        lead,
        sections,
        on_this_day,
        previous_date,
        next_date,
    }
}
