//! What a reader can choose for their editions, and the rules a choice
//! follows. Pure: the store and the API both go through `Settings`.

use serde::{Deserialize, Serialize};

use crate::editions::{REGIONS, Section};

/// A topic a reader may prefer or exclude. The key is stored, the name shown
/// and given to the model.
#[derive(Debug, PartialEq, Eq)]
pub struct Topic {
    pub key: &'static str,
    pub name: &'static str,
}

/// Every topic, in Hungarian alphabetical order ("Sz" after "S", "Ű" after "U").
pub const TOPICS: [Topic; 20] = [
    topic("animals", "Állatok"),
    topic("health", "Egészség és orvoslás"),
    topic("human_interest", "Emberi történetek"),
    topic("energy", "Energia"),
    topic("construction", "Építőipar és építészet"),
    topic("food", "Étel és ital"),
    topic("business", "Gazdaság és üzlet"),
    topic("technology", "Informatika és technológia"),
    topic("charity", "Jótékonyság és önkéntesség"),
    topic("environment", "Környezet és természet"),
    topic("transportation", "Közlekedés"),
    topic("community", "Közösség"),
    topic("arts", "Művészet és kultúra"),
    topic("education", "Oktatás"),
    topic("sports", "Sport"),
    topic("entertainment", "Szórakozás"),
    topic("science", "Tudomány"),
    topic("travel", "Utazás"),
    topic("space", "Űrkutatás"),
    topic("cities", "Városok és lakhatás"),
];

const fn topic(key: &'static str, name: &'static str) -> Topic {
    Topic { key, name }
}

/// What a reader chose for their editions. A new reader has the whole paper.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(try_from = "SettingsBody")]
pub struct Settings {
    /// The regions researched for their editions, in section order, at least one.
    pub regions: Vec<Section>,
    /// Topics to favour, in `TOPICS` order.
    pub preferred: Vec<&'static Topic>,
    /// Topics to avoid, in `TOPICS` order, none of them preferred.
    pub excluded: Vec<&'static Topic>,
    /// Whether their editions have the "On this day" column.
    pub on_this_day: bool,
}

/// Settings as a reader sends them, or as they are stored: not yet checked.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsBody {
    pub regions: Vec<String>,
    pub preferred_topics: Vec<String>,
    pub excluded_topics: Vec<String>,
    pub on_this_day: bool,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum InvalidSettings {
    #[error("unknown region {0}")]
    UnknownRegion(String),
    #[error("no region")]
    NoRegion,
    #[error("unknown topic {0}")]
    UnknownTopic(String),
    #[error("topic {0} is both preferred and excluded")]
    PreferredAndExcluded(&'static str),
}

impl TryFrom<SettingsBody> for Settings {
    type Error = InvalidSettings;

    /// Refuses an unknown region or topic key, no region at all, or a topic
    /// both preferred and excluded. Duplicates are dropped, the regions put
    /// into section order and the topics into `TOPICS` order.
    fn try_from(body: SettingsBody) -> Result<Self, Self::Error> {
        if let Some(unknown) = body
            .regions
            .iter()
            .find(|key| !REGIONS.iter().any(|region| region.key() == key.as_str()))
        {
            return Err(InvalidSettings::UnknownRegion(unknown.clone()));
        }
        let regions: Vec<Section> = REGIONS
            .into_iter()
            .filter(|region| body.regions.iter().any(|key| key == region.key()))
            .collect();
        if regions.is_empty() {
            return Err(InvalidSettings::NoRegion);
        }
        let preferred = topics(&body.preferred_topics)?;
        let excluded = topics(&body.excluded_topics)?;
        if let Some(both) = preferred.iter().find(|topic| excluded.contains(topic)) {
            return Err(InvalidSettings::PreferredAndExcluded(both.key));
        }
        Ok(Self {
            regions,
            preferred,
            excluded,
            on_this_day: body.on_this_day,
        })
    }
}

/// The topics with these keys, in `TOPICS` order, each once.
fn topics(keys: &[String]) -> Result<Vec<&'static Topic>, InvalidSettings> {
    if let Some(unknown) = keys
        .iter()
        .find(|key| !TOPICS.iter().any(|topic| topic.key == key.as_str()))
    {
        return Err(InvalidSettings::UnknownTopic(unknown.clone()));
    }
    Ok(TOPICS
        .iter()
        .filter(|topic| keys.iter().any(|key| key == topic.key))
        .collect())
}

/// Settings as the settings page shows them: every region, whether on or
/// off, and every topic with the reader's preference.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    regions: Vec<RegionChoice>,
    topics: Vec<TopicChoice>,
    on_this_day: bool,
}

#[derive(Debug, Serialize)]
struct RegionChoice {
    key: &'static str,
    name: &'static str,
    on: bool,
}

#[derive(Debug, Serialize)]
struct TopicChoice {
    key: &'static str,
    name: &'static str,
    preference: Preference,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "lowercase")]
enum Preference {
    Preferred,
    Neutral,
    Excluded,
}

impl From<Settings> for SettingsView {
    fn from(settings: Settings) -> Self {
        Self {
            regions: REGIONS
                .into_iter()
                .map(|region| RegionChoice {
                    key: region.key(),
                    name: region.name(),
                    on: settings.regions.contains(&region),
                })
                .collect(),
            topics: TOPICS
                .iter()
                .map(|topic| TopicChoice {
                    key: topic.key,
                    name: topic.name,
                    preference: if settings.preferred.contains(&topic) {
                        Preference::Preferred
                    } else if settings.excluded.contains(&topic) {
                        Preference::Excluded
                    } else {
                        Preference::Neutral
                    },
                })
                .collect(),
            on_this_day: settings.on_this_day,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    type Parsed = Result<Vec<Section>, InvalidSettings>;

    fn keys(keys: &[&str]) -> Vec<String> {
        keys.iter().map(|key| key.to_string()).collect()
    }

    fn parse(regions: &[&str]) -> Parsed {
        Settings::try_from(SettingsBody {
            regions: keys(regions),
            preferred_topics: vec![],
            excluded_topics: vec![],
            on_this_day: true,
        })
        .map(|settings| settings.regions)
    }

    type ParsedTopics = Result<(Vec<&'static str>, Vec<&'static str>), InvalidSettings>;

    fn parse_topics(preferred: &[&str], excluded: &[&str]) -> ParsedTopics {
        Settings::try_from(SettingsBody {
            regions: keys(&["zurich"]),
            preferred_topics: keys(preferred),
            excluded_topics: keys(excluded),
            on_this_day: true,
        })
        .map(|settings| {
            let keys = |topics: Vec<&'static Topic>| topics.iter().map(|topic| topic.key).collect();
            (keys(settings.preferred), keys(settings.excluded))
        })
    }

    #[test]
    fn regions() {
        use Section::*;
        let cases: [(&[&str], Parsed); 8] = [
            (&["zurich"], Ok(vec![Zurich])),
            (
                &[
                    "birmensdorf",
                    "zurich",
                    "switzerland",
                    "europe",
                    "world",
                    "hungary",
                    "ukraine",
                ],
                Ok(REGIONS.to_vec()),
            ),
            // Sorted into section order.
            (
                &["ukraine", "birmensdorf", "hungary"],
                Ok(vec![Birmensdorf, Hungary, Ukraine]),
            ),
            // Duplicates removed.
            (&["zurich", "europe", "zurich"], Ok(vec![Zurich, Europe])),
            (&[], Err(InvalidSettings::NoRegion)),
            (
                &["zurich", "mars"],
                Err(InvalidSettings::UnknownRegion("mars".into())),
            ),
            // "On this day" is a section, but not a region.
            (
                &["on_this_day"],
                Err(InvalidSettings::UnknownRegion("on_this_day".into())),
            ),
            (
                &["Zurich"],
                Err(InvalidSettings::UnknownRegion("Zurich".into())),
            ),
        ];
        for (keys, expected) in cases {
            assert_eq!(parse(keys), expected, "{keys:?}");
        }
    }

    #[test]
    fn topics() {
        type Case = (
            &'static [&'static str],
            &'static [&'static str],
            ParsedTopics,
        );
        let cases: [Case; 9] = [
            (&[], &[], Ok((vec![], vec![]))),
            (
                &["sports", "technology"],
                &["construction"],
                Ok((vec!["technology", "sports"], vec!["construction"])),
            ),
            // Sorted into list order.
            (
                &["space", "animals", "science"],
                &[],
                Ok((vec!["animals", "science", "space"], vec![])),
            ),
            // Duplicates removed.
            (
                &["sports", "sports"],
                &["food", "arts", "food"],
                Ok((vec!["sports"], vec!["food", "arts"])),
            ),
            (
                &["sports", "politics"],
                &[],
                Err(InvalidSettings::UnknownTopic("politics".into())),
            ),
            (
                &[],
                &["crime"],
                Err(InvalidSettings::UnknownTopic("crime".into())),
            ),
            (
                &["Sport"],
                &[],
                Err(InvalidSettings::UnknownTopic("Sport".into())),
            ),
            (
                &["sports", "travel"],
                &["travel"],
                Err(InvalidSettings::PreferredAndExcluded("travel")),
            ),
            // Every topic can be preferred.
            (
                &[
                    "animals",
                    "health",
                    "human_interest",
                    "energy",
                    "construction",
                    "food",
                    "business",
                    "technology",
                    "charity",
                    "environment",
                    "transportation",
                    "community",
                    "arts",
                    "education",
                    "sports",
                    "entertainment",
                    "science",
                    "travel",
                    "space",
                    "cities",
                ],
                &[],
                Ok((TOPICS.iter().map(|topic| topic.key).collect(), vec![])),
            ),
        ];
        for (preferred, excluded, expected) in cases {
            assert_eq!(
                parse_topics(preferred, excluded),
                expected,
                "{preferred:?} {excluded:?}"
            );
        }
    }

    #[test]
    fn on_this_day_is_kept() {
        let body = SettingsBody {
            regions: vec!["zurich".into()],
            preferred_topics: vec![],
            excluded_topics: vec![],
            on_this_day: false,
        };
        assert!(!Settings::try_from(body).unwrap().on_this_day);
    }
}
