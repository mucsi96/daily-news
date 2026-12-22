//! What a reader can choose for their editions, and the rules a choice
//! follows. Pure: the store and the API both go through `Settings`.

use serde::{Deserialize, Serialize};

use crate::editions::{REGIONS, Section};

/// What a reader chose for their editions. A new reader has the whole paper.
#[derive(Clone, Debug, PartialEq, Eq, Deserialize)]
#[serde(try_from = "SettingsBody")]
pub struct Settings {
    /// The regions researched for their editions, in section order, at least one.
    pub regions: Vec<Section>,
    /// Whether their editions have the "On this day" column.
    pub on_this_day: bool,
}

/// Settings as a reader sends them, or as they are stored: not yet checked.
#[derive(Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsBody {
    pub regions: Vec<String>,
    pub on_this_day: bool,
}

#[derive(Debug, PartialEq, Eq, thiserror::Error)]
pub enum InvalidSettings {
    #[error("unknown region {0}")]
    UnknownRegion(String),
    #[error("no region")]
    NoRegion,
}

impl TryFrom<SettingsBody> for Settings {
    type Error = InvalidSettings;

    /// Refuses an unknown region key or no region at all. Duplicates are
    /// dropped and the regions put into section order.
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
        Ok(Self {
            regions,
            on_this_day: body.on_this_day,
        })
    }
}

/// Settings as the settings page shows them: every region, whether on or off.
#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SettingsView {
    regions: Vec<RegionChoice>,
    on_this_day: bool,
}

#[derive(Debug, Serialize)]
struct RegionChoice {
    key: &'static str,
    name: &'static str,
    on: bool,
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
            on_this_day: settings.on_this_day,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    type Parsed = Result<Vec<Section>, InvalidSettings>;

    fn parse(regions: &[&str]) -> Parsed {
        Settings::try_from(SettingsBody {
            regions: regions.iter().map(|key| key.to_string()).collect(),
            on_this_day: true,
        })
        .map(|settings| settings.regions)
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
    fn on_this_day_is_kept() {
        let body = SettingsBody {
            regions: vec!["zurich".into()],
            on_this_day: false,
        };
        assert!(!Settings::try_from(body).unwrap().on_this_day);
    }
}
