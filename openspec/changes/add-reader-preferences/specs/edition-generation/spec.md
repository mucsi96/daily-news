# Spec Delta

## MODIFIED Requirements

### Requirement: The owner can start today's edition
When the signed-in reader's edition for today (Europe/Zurich date) does not exist or failed, the front page
SHALL offer "Print today's edition" (or "Try again" after a failure). Starting an edition SHALL need the
`manageEditions` role and SHALL start only the caller's own edition. The page SHALL then show that the
edition is being made, and show the edition once it is published, without a reload.

#### Scenario: Start the first edition
- **GIVEN** no editions
- **WHEN** the owner clicks "Print today's edition" on the front page
- **THEN** a notice says the edition is being made
- **AND** the new edition is shown when it is published

#### Scenario: Try again after a failure
- **GIVEN** today's edition failed
- **WHEN** the owner clicks "Try again"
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

### Requirement: Each region is researched with web search
The server SHALL research each region the edition's reader has on (out of Birmensdorf, Zurich, Switzerland,
Europe, World, Hungary, Ukraine) in its own model request with web search, asking for inspiring, motivating
or funny news from that region published in its recency window, written in English, as structured output of
at most two stories. A region the reader has off SHALL NOT be researched.

#### Scenario: One request per region
- **GIVEN** a reader with every region on
- **WHEN** their edition for 2026-12-21 is made
- **THEN** the model receives seven regional requests with web search enabled, each naming its region, the date 2026-12-21 and its recency window

#### Scenario: Only the reader's regions
- **GIVEN** a reader with only Zurich and Hungary on
- **WHEN** their edition is made
- **THEN** the model receives regional requests for Zurich and Hungary only
- **AND** the published edition has no other regional section

#### Scenario: Stories are in English
- **GIVEN** research for Hungary whose sources are in Hungarian
- **WHEN** the stories are written
- **THEN** the request asks for English, and the published stories are the English text the model returned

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

### Requirement: Topic preferences guide the research
Each research request, regional and "On this day", SHALL name the reader's Preferred topics as ones to
favour, without leaving out good stories on other topics, and the Excluded topics as ones to avoid unless
nothing else fits. A request for a reader with every topic Neutral SHALL name no topics.

#### Scenario: Preferred and excluded topics in the request
- **GIVEN** a reader who prefers "Sports" and "IT & technology" and excludes "Construction & architecture"
- **WHEN** their edition is made
- **THEN** every request the model receives asks to favour Sports and IT & technology stories, and to avoid Construction & architecture stories unless nothing else fits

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
