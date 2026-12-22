# Spec Delta

## Purpose

Lets each signed-in reader shape their own edition: which regions it covers, which topics it favours or
avoids, and whether it has an "On this day" column, from a settings page in the profile menu.

## ADDED Requirements

### Requirement: The header has a profile menu
The page header SHALL have a "Profile menu" button showing the signed-in reader's initials. It SHALL open a
menu with the reader's name and a "Settings" item that opens the settings page (`/settings`). The name comes
from the platform's sign-in profile; when it has no name, the email address is used.

#### Scenario: Open settings from the profile menu
- **GIVEN** the reader "Test User" is signed in
- **WHEN** they open the front page and click "Profile menu"
- **THEN** the button shows "TU" and the menu shows "Test User" and a "Settings" item
- **AND** choosing "Settings" opens `/settings`

#### Scenario: Settings page leads back to the paper
- **WHEN** the reader opens `/settings`
- **THEN** a link back to the latest edition is shown

### Requirement: A new reader starts with the whole paper
A reader who has never changed a setting SHALL have every region on, every topic Neutral and "On this day"
on, so their edition is made like the paper was before settings existed.

#### Scenario: Default settings
- **GIVEN** a reader who has never opened the settings page
- **WHEN** they open `/settings`
- **THEN** all seven regions are checked, every topic is Neutral and "On this day" is on

### Requirement: Regions can be chosen
The settings page SHALL list the seven regions in section order (Birmensdorf, Zurich, Switzerland, Europe,
World, Hungary, Ukraine), each as a checkbox. At least one region SHALL stay on: the last checked region
cannot be unchecked.

#### Scenario: Leave out a region
- **GIVEN** a reader with every region on
- **WHEN** they uncheck "Ukraine" and reload `/settings`
- **THEN** "Ukraine" is unchecked and the other six regions are checked

#### Scenario: The last region stays on
- **GIVEN** a reader whose only region is Zurich
- **WHEN** they open `/settings`
- **THEN** the "Zurich" checkbox is checked and disabled

### Requirement: Topics can be preferred or excluded
The settings page SHALL list these topics alphabetically, each with the choice Preferred, Neutral or
Excluded: Animals; Arts & culture; Business & economy; Charity & volunteering; Cities & housing; Community;
Construction & architecture; Education; Energy; Entertainment; Environment & nature; Food & drink; Health &
medicine; Human interest; IT & technology; Science; Space; Sports; Transportation; Travel.

#### Scenario: Prefer and exclude topics
- **GIVEN** a reader with every topic Neutral
- **WHEN** they choose Preferred for "Sports" and Excluded for "Construction & architecture" and reload `/settings`
- **THEN** "Sports" is Preferred, "Construction & architecture" is Excluded and every other topic is Neutral

#### Scenario: Topic list
- **WHEN** the reader opens `/settings`
- **THEN** the "Topics" section lists the twenty topics above, alphabetically

### Requirement: On this day can be switched off
The settings page SHALL have an "On this day" switch that says whether the reader's editions have the
"On this day" column.

#### Scenario: Switch off On this day
- **GIVEN** a reader with "On this day" on
- **WHEN** they switch "On this day" off and reload `/settings`
- **THEN** the switch is off

### Requirement: Changes are saved at once
Each change on the settings page SHALL be saved as soon as it is made, without a save button. The page
SHALL announce "Saved" when the change is stored. When saving fails, it SHALL say so and show the setting
as it was before the change.

#### Scenario: Change is saved
- **WHEN** the reader checks or unchecks a region
- **THEN** the page announces "Saved"

#### Scenario: Saving fails
- **GIVEN** the server answers the save with an error
- **WHEN** the reader unchecks "Ukraine"
- **THEN** the page says the change could not be saved, and "Ukraine" is checked again

### Requirement: Settings belong to the signed-in reader
Settings SHALL be read and changed only by the reader they belong to, identified by their platform account.
A reader needs the `readEditions` role. Settings that name an unknown region or topic, or that have no region,
SHALL be refused with 400 and change nothing.

#### Scenario: Each reader has their own settings
- **GIVEN** the owner has switched "On this day" off
- **WHEN** another reader opens `/settings`
- **THEN** their "On this day" switch is on

#### Scenario: Settings need a reader's sign-in
- **WHEN** settings are read or changed without a token, with an invalid one, or with one that lacks the `readEditions` role
- **THEN** the API answers 401 for a missing or invalid token and 403 for a missing role, and nothing changes

#### Scenario: Invalid settings are refused
- **WHEN** settings are saved with no region, an unknown region or an unknown topic
- **THEN** the API answers 400 and the stored settings do not change
