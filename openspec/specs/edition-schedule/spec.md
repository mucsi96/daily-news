# edition-schedule Specification

## Purpose

Makes each day's edition automatically early in the morning, so it is ready to read and print at
breakfast without anyone starting it.

## Requirements

### Requirement: Today's edition is made every morning
At the configured time of day (05:00 in production) in the Europe/Zurich time zone, the server SHALL start
that day's edition for every active reader who does not already have one being made or published, one reader
after another. A reader is active when they used the paper in the last 30 days. The schedule SHALL be
configurable to "manual", where nothing starts on its own.

#### Scenario: Morning run
- **GIVEN** the schedule is 05:00 and 2026-12-21 has no edition
- **WHEN** it is 05:00 on 2026-12-21 in Zurich
- **THEN** the 2026-12-21 edition is started

#### Scenario: Every reader gets an edition
- **GIVEN** the schedule is 05:00 and two readers who opened the paper this week have no edition for 2026-12-21
- **WHEN** it is 05:00 on 2026-12-21 in Zurich
- **THEN** a 2026-12-21 edition is made for each of them, from each reader's own settings

#### Scenario: Inactive reader is skipped
- **GIVEN** a reader who last opened the paper 31 days ago
- **WHEN** the morning run starts
- **THEN** no edition is made for that reader
- **AND** once they open the paper again, the next morning run makes their edition

#### Scenario: Already published
- **GIVEN** the owner already printed the 2026-12-21 edition by hand at 04:30
- **WHEN** it is 05:00 on 2026-12-21 in Zurich
- **THEN** no new edition is started for the owner

#### Scenario: Time zone change
- **GIVEN** the schedule is 05:00
- **WHEN** the clocks change for summer time
- **THEN** the edition still starts at 05:00 Zurich time

#### Scenario: Manual schedule
- **GIVEN** the schedule is "manual"
- **WHEN** a day passes
- **THEN** no edition is started on its own

### Requirement: A failed morning run is retried
When a reader's scheduled edition fails, the server SHALL try that reader's edition again up to two more
times, 15 minutes apart. After the last failure the edition stays failed until the reader tries again. One
reader's failure SHALL NOT affect another reader's edition.

#### Scenario: Second try succeeds
- **GIVEN** the 05:00 edition failed
- **WHEN** it is 05:15
- **THEN** the edition is made again, and is published when it succeeds

#### Scenario: All tries fail
- **GIVEN** the edition failed at 05:00, 05:15 and 05:30
- **WHEN** the owner opens the front page later that morning
- **THEN** it says "A mai számot nem sikerült kinyomtatni." and offers "Újrapróbálás"

#### Scenario: Only the failed reader is retried
- **GIVEN** at 05:00 the owner's edition failed and another reader's edition was published
- **WHEN** it is 05:15
- **THEN** only the owner's edition is made again

### Requirement: A missed morning run is caught up
When the server starts after the scheduled time, it SHALL start that day's edition for every active reader
who has no edition that day. An edition left "being made" by a server that stopped SHALL be marked failed
when the server starts, so it can be made again.

#### Scenario: Server was down at 05:00
- **GIVEN** the schedule is 05:00 and 2026-12-21 has no edition
- **WHEN** the server starts at 06:10 on 2026-12-21
- **THEN** the 2026-12-21 edition is started

#### Scenario: Interrupted edition
- **GIVEN** the server stopped while the 2026-12-21 edition was being made
- **WHEN** the server starts again that day
- **THEN** that edition is marked failed and is started again by the catch-up
