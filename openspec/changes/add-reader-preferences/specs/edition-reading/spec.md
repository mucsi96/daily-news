# Spec Delta

## MODIFIED Requirements

### Requirement: Front page shows the latest published edition
The front page (`/`) SHALL show the signed-in reader's most recent published edition. An edition that is
still being made or that failed is never shown as the front page's edition, and another reader's edition is
never shown.

#### Scenario: Latest edition on the front page
- **GIVEN** published editions for 2026-12-20 and 2026-12-21
- **WHEN** the owner opens the front page
- **THEN** the edition of Monday, 21 December 2026 is shown

#### Scenario: Edition being made is not shown
- **GIVEN** a published edition for 2026-12-20 and an edition for 2026-12-21 that is being made
- **WHEN** the owner opens the front page
- **THEN** the edition of 20 December 2026 is shown
- **AND** a notice says that today's edition is still at the printer

#### Scenario: Another reader's edition is not shown
- **GIVEN** the owner's published edition for 2026-12-20 and another reader's published edition for 2026-12-21
- **WHEN** the owner opens the front page
- **THEN** the owner's edition of 20 December 2026 is shown

### Requirement: Edition shows the newspaper's front matter
An edition SHALL show the nameplate "Daily News", the weekday and date, and the edition number
("No. N"), where N counts the reader's own published editions up to and including this one.

#### Scenario: Folio line
- **GIVEN** three published editions, the latest for 2026-12-21
- **WHEN** the owner opens the edition of 2026-12-21
- **THEN** the page shows the heading "Daily News", "Monday, 21 December 2026" and "No. 3"

#### Scenario: Numbers count the reader's own editions
- **GIVEN** another reader has five published editions and the owner has one, for 2026-12-21
- **WHEN** the owner opens the edition of 2026-12-21
- **THEN** the page shows "No. 1"

### Requirement: Editions can be opened by date and browsed
Each of the reader's published editions SHALL have its own address (`/editions/<YYYY-MM-DD>`). An edition
SHALL link to the reader's previous and next published edition when they exist. Another reader's edition is
never opened or linked.

#### Scenario: Open an earlier edition
- **GIVEN** published editions for 2026-12-19, 2026-12-20 and 2026-12-21
- **WHEN** the owner opens the 2026-12-20 edition and follows "Previous edition"
- **THEN** the 2026-12-19 edition is shown at `/editions/2026-12-19`
- **AND** it has a "Next edition" link but no "Previous edition" link

#### Scenario: No edition on that date
- **WHEN** the owner opens `/editions/2026-01-01` and there is no published edition for that date
- **THEN** a notice says there is no edition for 1 January 2026, with a link to the latest edition

#### Scenario: Another reader's date
- **GIVEN** only another reader has a published edition for 2026-12-20
- **WHEN** the owner opens `/editions/2026-12-20`
- **THEN** a notice says there is no edition for 20 December 2026

### Requirement: Reading needs the owner's sign-in
Every edition API request SHALL require a valid platform access token with the `readEditions`
role, and SHALL answer only with the caller's own editions. Responses SHALL contain only the edition's
published content, never the model's raw answers or the research that was not used.

#### Scenario: Request without a valid token
- **WHEN** an edition is requested without a token, with an invalid one, or with one that lacks the `readEditions` role
- **THEN** the API answers 401 for a missing or invalid token and 403 for a missing role

#### Scenario: Only published content is returned
- **WHEN** an edition is requested
- **THEN** the response has its stories and their sources, and no raw model output

#### Scenario: Another reader's edition is not returned
- **GIVEN** only another reader has a published edition for 2026-12-20
- **WHEN** the owner requests the edition for 2026-12-20
- **THEN** the API answers 404

## ADDED Requirements

### Requirement: Editions printed before readers existed are kept
Editions made before editions belonged to readers SHALL become the editions of the first reader with the
`manageEditions` role who signs in after the upgrade, with their numbers, stories and sources unchanged.

#### Scenario: Owner keeps the earlier editions
- **GIVEN** three editions printed before the upgrade, the latest for 2026-12-21
- **WHEN** the owner signs in after the upgrade and opens the front page
- **THEN** the edition of 21 December 2026 is shown as "No. 3", with "Previous edition"

#### Scenario: A reader without manageEditions does not take them
- **GIVEN** editions printed before the upgrade
- **WHEN** a reader with only the `readEditions` role signs in first
- **THEN** that reader sees that no edition has been printed yet
- **AND** the owner still gets the earlier editions when they sign in
