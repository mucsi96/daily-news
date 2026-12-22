# edition-reading Specification

## Purpose

Lets the owner read the daily editions in the web app as a newspaper: the latest one on the front
page, any earlier one by date, every story with its sources.

## Requirements

### Requirement: Front page shows the latest published edition
The front page (`/`) SHALL show the most recent published edition. An edition that is still being
made or that failed is never shown as the front page's edition.

#### Scenario: Latest edition on the front page
- **GIVEN** published editions for 2026-12-20 and 2026-12-21
- **WHEN** the owner opens the front page
- **THEN** the edition of Monday, 21 December 2026 is shown

#### Scenario: Edition being made is not shown
- **GIVEN** a published edition for 2026-12-20 and an edition for 2026-12-21 that is being made
- **WHEN** the owner opens the front page
- **THEN** the edition of 20 December 2026 is shown
- **AND** a notice says that today's edition is still at the printer

### Requirement: Edition shows the newspaper's front matter
An edition SHALL show the nameplate "Daily News", the weekday and date, and the edition number
("No. N"), where N counts the published editions up to and including this one.

#### Scenario: Folio line
- **GIVEN** three published editions, the latest for 2026-12-21
- **WHEN** the owner opens the edition of 2026-12-21
- **THEN** the page shows the heading "Daily News", "Monday, 21 December 2026" and "No. 3"

### Requirement: Stories are grouped into sections in a fixed order
An edition SHALL show its lead story first, then one section per region in the order Birmensdorf,
Zurich, Switzerland, Europe, World, Hungary, Ukraine, then "On this day". A section with no stories is
not shown. Within a section, stories keep the order they were stored in.

#### Scenario: Section order
- **GIVEN** an edition with stories in the Hungary, Birmensdorf, Europe and World sections and two "On this day" stories
- **WHEN** the owner opens it
- **THEN** the sections appear as Birmensdorf, Europe, World, Hungary, On this day

#### Scenario: Empty section is omitted
- **GIVEN** an edition with no Ukraine story
- **WHEN** the owner opens it
- **THEN** no Ukraine section is shown

#### Scenario: Lead story
- **GIVEN** an edition whose lead story is a Zurich story
- **WHEN** the owner opens it
- **THEN** that story is shown first, above the sections, and is not repeated in the Zurich section

### Requirement: Each story shows its text and its sources
Each story SHALL show its headline, its deck when it has one, its body paragraphs and a "Sources"
line that links each source by its publication name, opening the source's address. A citation in a
paragraph, such as `([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))`, SHALL show as its
names in parentheses, each linking its address; only `http` and `https` addresses SHALL become
links. An "On this day" story SHALL also show the year it happened.

#### Scenario: Story with two sources
- **GIVEN** a story "Village choir fills the church" with sources "Limmattaler Zeitung" and "Gemeinde Birmensdorf"
- **WHEN** the owner opens its edition
- **THEN** the story's article shows the headline, its paragraphs, and links named "Limmattaler Zeitung" and "Gemeinde Birmensdorf" to their addresses

#### Scenario: Inline citation is a link
- **GIVEN** a story paragraph "She competed. ([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))"
- **WHEN** the owner opens its edition
- **THEN** the paragraph reads "She competed. (birmensdorfer.ch)" and "birmensdorfer.ch" links to `https://birmensdorfer.ch/getroffen/`

#### Scenario: On this day story shows its year
- **GIVEN** an "On this day" story about 1968
- **WHEN** the owner opens its edition
- **THEN** the story shows "1968" with its headline

### Requirement: Editions can be opened by date and browsed
Each published edition SHALL have its own address (`/editions/<YYYY-MM-DD>`). An edition SHALL link
to the previous and the next published edition when they exist.

#### Scenario: Open an earlier edition
- **GIVEN** published editions for 2026-12-19, 2026-12-20 and 2026-12-21
- **WHEN** the owner opens the 2026-12-20 edition and follows "Previous edition"
- **THEN** the 2026-12-19 edition is shown at `/editions/2026-12-19`
- **AND** it has a "Next edition" link but no "Previous edition" link

#### Scenario: No edition on that date
- **WHEN** the owner opens `/editions/2026-01-01` and there is no published edition for that date
- **THEN** a notice says there is no edition for 1 January 2026, with a link to the latest edition

### Requirement: States without a readable edition are explained
The front page SHALL explain, with a newspaper-style notice, when there is no published edition yet,
when today's edition is being made, and when today's edition failed.

#### Scenario: No edition yet
- **GIVEN** no editions
- **WHEN** the owner opens the front page
- **THEN** a heading says that no edition has been printed yet

#### Scenario: Today's edition failed
- **GIVEN** a published edition for yesterday and a failed edition for today
- **WHEN** the owner opens the front page
- **THEN** yesterday's edition is shown with a notice that today's edition could not be printed

### Requirement: Reading needs the owner's sign-in
Every edition API request SHALL require a valid platform access token with the `readEditions`
role. Responses SHALL contain only the edition's published content, never the model's raw answers
or the research that was not used.

#### Scenario: Request without a valid token
- **WHEN** an edition is requested without a token, with an invalid one, or with one that lacks the `readEditions` role
- **THEN** the API answers 401 for a missing or invalid token and 403 for a missing role

#### Scenario: Only published content is returned
- **WHEN** an edition is requested
- **THEN** the response has its stories and their sources, and no raw model output
