# on-this-day Specification

## Purpose

Adds a daily "On this day" feature to each edition: a few interesting, funny or inspiring events
that happened on the edition's calendar day in earlier years, researched from real sources.

## Requirements

### Requirement: Stories from the past are researched for the edition's day
When an edition is made for a reader who has "On this day" on, the server SHALL research, in its own model
request with web search, up to three interesting, funny or inspiring events that happened on the edition's
month and day in an earlier year, written in Hungarian as structured output with the year of each event. When
the reader has "On this day" off, no such request SHALL be made and the edition SHALL have no "On this day"
section.

#### Scenario: Request names the calendar day
- **WHEN** an edition for 2026-12-21 is made
- **THEN** the model receives an "On this day" request with web search for 21 December, asking for events before 2026

#### Scenario: Stories shown with their year
- **GIVEN** the model returns events from 1898 and 1968 for 21 December
- **WHEN** the edition is published
- **THEN** its "Ezen a napon" section shows both stories with their years, earliest first

#### Scenario: On this day switched off
- **GIVEN** a reader who switched "On this day" off
- **WHEN** their edition is made
- **THEN** the model receives no "On this day" request
- **AND** the published edition has no "On this day" section

### Requirement: Stories from the past are checked like the news
A story from the past SHALL follow the same source and length rules as a regional story (sources the
web search returned, 1 to 4 sources, newspaper lengths), but no recency window. Its year SHALL be
earlier than the edition's year. A story SHALL be dropped as a repeat when an "On this day" story
from an earlier edition of the same reader has the same year and shares a source address with it.

#### Scenario: Future year is dropped
- **GIVEN** the model returns an "On this day" story dated 2027 for the 2026-12-21 edition
- **WHEN** the edition is made
- **THEN** that story is not published

#### Scenario: Same event as last year is dropped
- **GIVEN** the 2025-12-21 edition told a 1968 event with source `https://en.wikipedia.org/wiki/Apollo_8`
- **WHEN** the 2026-12-21 edition's research returns a 1968 story with that source
- **THEN** that story is not published

#### Scenario: Different events may share a source
- **GIVEN** an earlier edition told a 1913 event with source `https://en.wikipedia.org/wiki/December_21`
- **WHEN** research returns a 1898 story with that source
- **THEN** that story is published

#### Scenario: Another reader's event may be told
- **GIVEN** another reader's 2025-12-21 edition told a 1968 event with source `https://en.wikipedia.org/wiki/Apollo_8`
- **WHEN** the owner's 2026-12-21 research returns a 1968 story with that source
- **THEN** that story is published in the owner's edition

### Requirement: On this day does not decide whether an edition is published
A failed or empty "On this day" request SHALL leave the section out and SHALL NOT, on its own, make
the edition fail or publish it.

#### Scenario: On this day fails
- **GIVEN** the model fails for the "On this day" request and returns kept stories for the regions
- **WHEN** the edition is made
- **THEN** it is published without an "On this day" section
