# reader-settings Specification

## Purpose

Lets each signed-in reader shape their own edition: which regions it covers, which topics it favours or
avoids, and whether it has an "On this day" column, from a settings page in the profile menu.

## Requirements

### Requirement: The header has a profile menu
The page header SHALL have a "Profilmenü" button showing the signed-in reader's initials. It SHALL open a
menu with the reader's name and a "Beállítások" item that opens the settings page (`/settings`). The name
comes from the platform's sign-in profile; when it has no name, the email address is used.

#### Scenario: Open settings from the profile menu
- **GIVEN** the reader "Test User" is signed in
- **WHEN** they open the front page and click "Profilmenü"
- **THEN** the button shows "TU" and the menu shows "Test User" and a "Beállítások" item
- **AND** choosing "Beállítások" opens `/settings` with the heading "Beállítások"

#### Scenario: Settings page leads back to the paper
- **WHEN** the reader opens `/settings`
- **THEN** a link "Vissza az újsághoz" leads to the latest edition

### Requirement: A new reader starts with the whole paper
A reader who has never changed a setting SHALL have every region on, every topic "Semleges" (neutral) and
"Ezen a napon" on, so their edition is made like the paper was before settings existed.

#### Scenario: Default settings
- **GIVEN** a reader who has never opened the settings page
- **WHEN** they open `/settings`
- **THEN** all seven regions are checked, every topic is "Semleges" and the "Ezen a napon rovat" switch is on

### Requirement: Regions can be chosen
The settings page SHALL list the seven regions under "Régiók" in section order (Birmensdorf, Zürich,
Svájc, Európa, Világ, Magyarország, Ukrajna), each as a checkbox. At least one region SHALL stay on: the
last checked region cannot be unchecked.

#### Scenario: Leave out a region
- **GIVEN** a reader with every region on
- **WHEN** they uncheck "Ukrajna" and reload `/settings`
- **THEN** "Ukrajna" is unchecked and the other six regions are checked

#### Scenario: The last region stays on
- **GIVEN** a reader whose only region is Zurich
- **WHEN** they open `/settings`
- **THEN** the "Zürich" checkbox is checked and disabled

### Requirement: Topics can be preferred or excluded
The settings page SHALL list these topics under "Témák", in this order, each with the choice "Előnyben"
(preferred), "Semleges" (neutral) or "Kizárva" (excluded): Állatok; Egészség és orvoslás; Emberi
történetek; Energia; Építőipar és építészet; Étel és ital; Gazdaság és üzlet; Informatika és technológia;
Jótékonyság és önkéntesség; Környezet és természet; Közlekedés; Közösség; Művészet és kultúra; Oktatás;
Sport; Szórakozás; Tudomány; Utazás; Űrkutatás; Városok és lakhatás.

#### Scenario: Prefer and exclude topics
- **GIVEN** a reader with every topic "Semleges"
- **WHEN** they choose "Előnyben" for "Sport" and "Kizárva" for "Építőipar és építészet" and reload `/settings`
- **THEN** "Sport" is "Előnyben", "Építőipar és építészet" is "Kizárva" and every other topic is "Semleges"

#### Scenario: Topic list
- **WHEN** the reader opens `/settings`
- **THEN** the "Témák" section lists the twenty topics above, in that order

### Requirement: On this day can be switched off
The settings page SHALL have an "Ezen a napon rovat" switch that says whether the reader's editions have
the "On this day" column.

#### Scenario: Switch off On this day
- **GIVEN** a reader with "On this day" on
- **WHEN** they switch "Ezen a napon rovat" off and reload `/settings`
- **THEN** the switch is off

### Requirement: Changes are saved at once
Each change on the settings page SHALL be saved as soon as it is made, without a save button. The page
SHALL announce "Mentve" when the change is stored. When saving fails, it SHALL say "A módosítást nem
sikerült menteni." and show the setting as it was before the change.

#### Scenario: Change is saved
- **WHEN** the reader checks or unchecks a region
- **THEN** the page announces "Mentve"

#### Scenario: Saving fails
- **GIVEN** the server answers the save with an error
- **WHEN** the reader unchecks "Ukrajna"
- **THEN** the page says "A módosítást nem sikerült menteni.", and "Ukrajna" is checked again

### Requirement: Settings belong to the signed-in reader
Settings SHALL be read and changed only by the reader they belong to, identified by their platform account.
A reader needs the `readEditions` role. Settings that name an unknown region or topic, or that have no region,
SHALL be refused with 400 and change nothing.

#### Scenario: Each reader has their own settings
- **GIVEN** the owner has switched "On this day" off
- **WHEN** another reader opens `/settings`
- **THEN** their "Ezen a napon rovat" switch is on

#### Scenario: Settings need a reader's sign-in
- **WHEN** settings are read or changed without a token, with an invalid one, or with one that lacks the `readEditions` role
- **THEN** the API answers 401 for a missing or invalid token and 403 for a missing role, and nothing changes

#### Scenario: Invalid settings are refused
- **WHEN** settings are saved with no region, an unknown region or an unknown topic
- **THEN** the API answers 400 and the stored settings do not change
