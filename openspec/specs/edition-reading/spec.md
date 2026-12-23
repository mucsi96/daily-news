# edition-reading Specification

## Purpose

Lets the owner read the daily editions in the web app as a newspaper: the latest one on the front
page, any earlier one by date, every story with its sources.

## Requirements

### Requirement: Front page shows the latest published edition
The front page (`/`) SHALL show the signed-in reader's most recent published edition. An edition that is
still being made or that failed is never shown as the front page's edition, and another reader's edition is
never shown.

#### Scenario: Latest edition on the front page
- **GIVEN** published editions for 2026-12-20 and 2026-12-21
- **WHEN** the owner opens the front page
- **THEN** the edition of "2026. december 21., hétfő" is shown

#### Scenario: Edition being made is not shown
- **GIVEN** a published edition for 2026-12-20 and an edition for 2026-12-21 that is being made
- **WHEN** the owner opens the front page
- **THEN** the edition of 20 December 2026 is shown
- **AND** a notice says "A mai szám még a nyomdában van."

#### Scenario: Another reader's edition is not shown
- **GIVEN** the owner's published edition for 2026-12-20 and another reader's published edition for 2026-12-21
- **WHEN** the owner opens the front page
- **THEN** the owner's edition of 20 December 2026 is shown

### Requirement: Edition shows the newspaper's front matter
An edition SHALL show the nameplate "Daily News", the date and weekday in Hungarian, and the edition
number ("N. szám"), where N counts the reader's own published editions up to and including this one.

#### Scenario: Folio line
- **GIVEN** three published editions, the latest for 2026-12-21
- **WHEN** the owner opens the edition of 2026-12-21
- **THEN** the page shows the heading "Daily News", "2026. december 21., hétfő" and "3. szám"

#### Scenario: Numbers count the reader's own editions
- **GIVEN** another reader has five published editions and the owner has one, for 2026-12-21
- **WHEN** the owner opens the edition of 2026-12-21
- **THEN** the page shows "1. szám"

### Requirement: Stories are grouped into sections in a fixed order
An edition SHALL show its lead story first, then one section per region in the order Birmensdorf,
Zürich, Svájc, Európa, Világ, Magyarország, Ukrajna, then "Ezen a napon". A section with no stories is
not shown. Within a section, stories keep the order they were stored in.

#### Scenario: Section order
- **GIVEN** an edition with stories in the Hungary, Birmensdorf, Europe and World sections and two "On this day" stories
- **WHEN** the owner opens it
- **THEN** the sections appear as Birmensdorf, Európa, Világ, Magyarország, Ezen a napon

#### Scenario: Empty section is omitted
- **GIVEN** an edition with no Ukraine story
- **WHEN** the owner opens it
- **THEN** no "Ukrajna" section is shown

#### Scenario: Lead story
- **GIVEN** an edition whose lead story is a Zurich story
- **WHEN** the owner opens it
- **THEN** that story is shown first, above the sections, and is not repeated in the "Zürich" section

### Requirement: Each story shows its text and its sources
Each story SHALL show its headline, its deck when it has one, its body paragraphs and a "Források"
line that links each source by its publication name, opening the source's address. A citation in a
paragraph, such as `([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))`, SHALL show as its
names in parentheses, each linking its address; only `http` and `https` addresses SHALL become
links. An "On this day" story SHALL also show the year it happened.

#### Scenario: Story with two sources
- **GIVEN** a story "Megtelt a templom a falusi kórus koncertjén" with sources "Limmattaler Zeitung" and "Gemeinde Birmensdorf"
- **WHEN** the owner opens its edition
- **THEN** the story's article shows the headline, its paragraphs, and a "Források" line with links named "Limmattaler Zeitung" and "Gemeinde Birmensdorf" to their addresses

#### Scenario: Inline citation is a link
- **GIVEN** a story paragraph "Versenyzett. ([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))"
- **WHEN** the owner opens its edition
- **THEN** the paragraph reads "Versenyzett. (birmensdorfer.ch)" and "birmensdorfer.ch" links to `https://birmensdorfer.ch/getroffen/`

#### Scenario: On this day story shows its year
- **GIVEN** an "On this day" story about 1968
- **WHEN** the owner opens its edition
- **THEN** the story shows "1968" with its headline

### Requirement: Editions can be opened by date and browsed
Each of the reader's published editions SHALL have its own address (`/editions/<YYYY-MM-DD>`). An edition
SHALL link to the reader's previous ("Előző szám") and next ("Következő szám") published edition when they
exist. Another reader's edition is never opened or linked.

#### Scenario: Open an earlier edition
- **GIVEN** published editions for 2026-12-19, 2026-12-20 and 2026-12-21
- **WHEN** the owner opens the 2026-12-20 edition and follows "Előző szám"
- **THEN** the 2026-12-19 edition is shown at `/editions/2026-12-19`
- **AND** it has a "Következő szám" link but no "Előző szám" link

#### Scenario: No edition on that date
- **WHEN** the owner opens `/editions/2026-01-01` and there is no published edition for that date
- **THEN** a notice says "Erre a napra nincs szám: 2026. január 1.", with a link "A legfrissebb szám" to the latest edition

#### Scenario: Another reader's date
- **GIVEN** only another reader has a published edition for 2026-12-20
- **WHEN** the owner opens `/editions/2026-12-20`
- **THEN** a notice says "Erre a napra nincs szám: 2026. december 20."

### Requirement: States without a readable edition are explained
The front page SHALL explain, with a newspaper-style notice, when there is no published edition yet,
when today's edition is being made, and when today's edition failed.

#### Scenario: No edition yet
- **GIVEN** no editions
- **WHEN** the owner opens the front page
- **THEN** a heading says "Még nem jelent meg szám."

#### Scenario: Today's edition failed
- **GIVEN** a published edition for yesterday and a failed edition for today
- **WHEN** the owner opens the front page
- **THEN** yesterday's edition is shown with the notice "A mai számot nem sikerült kinyomtatni."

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

### Requirement: The paper is in Hungarian
Everything the web app shows around the stories SHALL be in Hungarian: the page language (`lang="hu"`),
section names, dates, labels, links, buttons and notices. The nameplate "Daily News" stays as it is.
Editions made before stories were written in Hungarian keep their English stories inside the Hungarian
page.

#### Scenario: Hungarian frame
- **WHEN** the owner opens an edition
- **THEN** the page's language is Hungarian, and it shows "Daily News", a "Nyomtatás" item in the profile menu and a "Források" line under each story

#### Scenario: Earlier English edition
- **GIVEN** an edition whose stories were written in English
- **WHEN** the owner opens it
- **THEN** its stories are shown as they were written, with Hungarian section names, date and labels

### Requirement: Editions printed before readers existed are kept
Editions made before editions belonged to readers SHALL become the editions of the first reader with the
`manageEditions` role who signs in after the upgrade, with their numbers, stories and sources unchanged.

#### Scenario: Owner keeps the earlier editions
- **GIVEN** three editions printed before the upgrade, the latest for 2026-12-21
- **WHEN** the owner signs in after the upgrade and opens the front page
- **THEN** the edition of 21 December 2026 is shown as "3. szám", with "Előző szám"

#### Scenario: A reader without manageEditions does not take them
- **GIVEN** editions printed before the upgrade
- **WHEN** a reader with only the `readEditions` role signs in first
- **THEN** that reader sees that no edition has been printed yet
- **AND** the owner still gets the earlier editions when they sign in
