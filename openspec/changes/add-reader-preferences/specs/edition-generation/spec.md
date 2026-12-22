# Spec Delta

## MODIFIED Requirements

### Requirement: The owner can start today's edition
When the signed-in reader's edition for today (Europe/Zurich date) does not exist or failed, the front page
SHALL offer "Mai szám elkészítése" (or "Újrapróbálás" after a failure). Starting an edition SHALL need the
`manageEditions` role and SHALL start only the caller's own edition. The page SHALL then show that the
edition is being made, and show the edition once it is published, without a reload.

#### Scenario: Start the first edition
- **GIVEN** no editions
- **WHEN** the owner clicks "Mai szám elkészítése" on the front page
- **THEN** a notice says "A mai szám még a nyomdában van."
- **AND** the new edition is shown when it is published

#### Scenario: Try again after a failure
- **GIVEN** today's edition failed
- **WHEN** the owner clicks "Újrapróbálás"
- **THEN** today's edition is made again and shown when it is published

#### Scenario: Only one edition per day
- **WHEN** an edition is started for a date on which the caller already has an edition being made or published
- **THEN** the API answers 409 and nothing changes

#### Scenario: Another reader's edition does not block
- **GIVEN** another reader's edition for today is published
- **WHEN** the owner starts today's edition
- **THEN** the owner's edition is made, and the other reader's edition does not change

#### Scenario: Only today's edition can be started
- **WHEN** an edition is started for a date other than today in Zurich
- **THEN** the API answers 400 and no edition is made

#### Scenario: Starting needs the manageEditions role
- **WHEN** an edition is started with a token that lacks the `manageEditions` role
- **THEN** the API answers 403 and no edition is made

### Requirement: Regional stories are not repeated
A regional story SHALL be dropped when any of its source addresses is a source of a regional story
published in the same reader's editions of the previous 30 days.

#### Scenario: Story told yesterday is dropped
- **GIVEN** yesterday's edition has a story with source `https://example.ch/choir`
- **WHEN** today's research returns a story with that source again
- **THEN** that story is not published today

#### Scenario: Another reader's story may be told
- **GIVEN** another reader's edition of yesterday has a story with source `https://example.ch/choir`
- **WHEN** today's research for the owner returns a story with that source
- **THEN** that story is published in the owner's edition

## ADDED Requirements

### Requirement: The reader's regions are researched in Hungarian
The server SHALL research each region the edition's reader has on (out of Birmensdorf, Zurich, Switzerland,
Europe, World, Hungary, Ukraine) in its own model request with web search, asking for inspiring, motivating
or funny news from that region published in its recency window, written in Hungarian, as structured output
of at most two stories. A region the reader has off SHALL NOT be researched.

#### Scenario: One request per region
- **GIVEN** a reader with every region on
- **WHEN** their edition for 2026-12-21 is made
- **THEN** the model receives seven regional requests with web search enabled, each naming its region, the date 2026-12-21 and its recency window

#### Scenario: Only the reader's regions
- **GIVEN** a reader with only Zurich and Hungary on
- **WHEN** their edition is made
- **THEN** the model receives regional requests for Zurich and Hungary only
- **AND** the published edition has no other regional section

#### Scenario: Stories are in Hungarian
- **GIVEN** research for Zurich whose sources are in German
- **WHEN** the stories are written
- **THEN** the request asks for Hungarian, and the published stories are the Hungarian text the model returned


### Requirement: Topic preferences guide the research
Each research request, regional and "On this day", SHALL name the reader's Preferred topics as ones to
favour, without leaving out good stories on other topics, and the Excluded topics as ones to avoid unless
nothing else fits. A request for a reader with every topic Neutral SHALL name no topics.

#### Scenario: Preferred and excluded topics in the request
- **GIVEN** a reader who prefers "Sport" and "Informatika és technológia" and excludes "Építőipar és építészet"
- **WHEN** their edition is made
- **THEN** every request the model receives asks to favour Sport and Informatika és technológia stories, and to avoid Építőipar és építészet stories unless nothing else fits

#### Scenario: No preferences
- **GIVEN** a reader with every topic Neutral
- **WHEN** their edition is made
- **THEN** no request names a topic to favour or avoid

### Requirement: Settings apply to the next edition made
An edition SHALL be made with the reader's settings at the moment it starts. Changing settings SHALL NOT
change an edition that is published or being made.

#### Scenario: Change after publishing
- **GIVEN** the owner's edition for today is published with a Ukraine section
- **WHEN** the owner switches Ukraine off
- **THEN** today's edition still shows its Ukraine section, and the next edition made has none

## REMOVED Requirements

### Requirement: Each region is researched with web search
**Reason**: The paper now researches only the regions the reader has on, and writes its stories in Hungarian instead of English.
**Migration**: Replaced by "The reader's regions are researched in Hungarian", which keeps one web-search request per region, the recency windows and the two-story limit.
