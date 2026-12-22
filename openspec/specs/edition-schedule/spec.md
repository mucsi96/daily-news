# edition-schedule Specification

## Purpose

Makes each day's edition automatically early in the morning, so it is ready to read and print at
breakfast without anyone starting it.

## Requirements

### Requirement: Today's edition is made every morning
At the configured time of day (05:00 in production) in the Europe/Zurich time zone, the server SHALL
start that day's edition unless the day already has an edition being made or published. The schedule
SHALL be configurable to "manual", where nothing starts on its own.

#### Scenario: Morning run
- **GIVEN** the schedule is 05:00 and 2026-12-21 has no edition
- **WHEN** it is 05:00 on 2026-12-21 in Zurich
- **THEN** the 2026-12-21 edition is started

#### Scenario: Already published
- **GIVEN** the owner already printed the 2026-12-21 edition by hand at 04:30
- **WHEN** it is 05:00 on 2026-12-21 in Zurich
- **THEN** no new edition is started

#### Scenario: Time zone change
- **GIVEN** the schedule is 05:00
- **WHEN** the clocks change for summer time
- **THEN** the edition still starts at 05:00 Zurich time

#### Scenario: Manual schedule
- **GIVEN** the schedule is "manual"
- **WHEN** a day passes
- **THEN** no edition is started on its own

### Requirement: A failed morning run is retried
When the scheduled edition fails, the server SHALL try again up to two more times, 15 minutes apart.
After the last failure the edition stays failed until the owner tries again.

#### Scenario: Second try succeeds
- **GIVEN** the 05:00 edition failed
- **WHEN** it is 05:15
- **THEN** the edition is made again, and is published when it succeeds

#### Scenario: All tries fail
- **GIVEN** the edition failed at 05:00, 05:15 and 05:30
- **WHEN** the owner opens the front page later that morning
- **THEN** it says today's edition could not be printed and offers "Try again"

### Requirement: A missed morning run is caught up
When the server starts after the scheduled time and the day has no edition, it SHALL start that
day's edition. An edition left "being made" by a server that stopped SHALL be marked failed when the
server starts, so it can be made again.

#### Scenario: Server was down at 05:00
- **GIVEN** the schedule is 05:00 and 2026-12-21 has no edition
- **WHEN** the server starts at 06:10 on 2026-12-21
- **THEN** the 2026-12-21 edition is started

#### Scenario: Interrupted edition
- **GIVEN** the server stopped while the 2026-12-21 edition was being made
- **WHEN** the server starts again that day
- **THEN** that edition is marked failed and is started again by the catch-up
