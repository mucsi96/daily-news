# edition-generation Specification

## Purpose

Makes an edition from real, current news: each region's section is researched on the web, the model
writes the stories in English, and the server keeps only stories that are backed by sources the
research really found, recent, and not told before.

## Requirements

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

### Requirement: A story is kept only if its sources were really found
Each story SHALL have between one and four sources, each with a publication name, title, address and
publication date. A story SHALL be dropped when any of its source addresses was not among the
results the web search returned for that request.

#### Scenario: Invented source is dropped
- **GIVEN** the model returns two Zurich stories and one cites an address the web search did not return
- **WHEN** the edition is made
- **THEN** only the other Zurich story is published, with its sources stored

#### Scenario: Story without sources is dropped
- **GIVEN** the model returns a story with no sources
- **WHEN** the edition is made
- **THEN** that story is not published

### Requirement: Stories are recent
A regional story SHALL be dropped when its newest source was published before the region's recency
window: 14 days for Birmensdorf, 7 days for Zurich, and 3 days for Switzerland, Europe, World,
Hungary and Ukraine, counted back from the edition's date.

#### Scenario: Old news is dropped
- **GIVEN** an edition for 2026-12-21 and a Europe story whose newest source is from 2026-12-15
- **WHEN** the edition is made
- **THEN** that story is not published

#### Scenario: Village news may be older
- **GIVEN** an edition for 2026-12-21 and a Birmensdorf story whose newest source is from 2026-12-10
- **WHEN** the edition is made
- **THEN** that story is published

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

### Requirement: Story text has newspaper lengths
A story SHALL have a headline of at most 90 characters, an optional deck of at most 140 characters,
and a body of 1 to 4 paragraphs and at most 180 words. A story outside these limits SHALL be
dropped.

#### Scenario: Overlong story is dropped
- **GIVEN** the model returns a Switzerland story whose body has 400 words
- **WHEN** the edition is made
- **THEN** that story is not published

### Requirement: Paragraphs cite only the story's own sources
A citation the model writes in parentheses after a sentence, such as
`([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))`, SHALL be kept in the paragraph only
for the links to one of the story's own sources, with that source's address; a citation with no such
link SHALL be removed. Any other link SHALL be reduced to its text, and the headline and deck SHALL be
plain text. Citations SHALL NOT count toward the story's length.

#### Scenario: Inline citation links its source
- **GIVEN** the model writes a Birmensdorf paragraph ending in "championship. ([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/?utm_source=openai))" and the story's source is `https://birmensdorfer.ch/getroffen/`
- **WHEN** the edition is published
- **THEN** the paragraph ends in "championship. (birmensdorfer.ch)", where "birmensdorfer.ch" links to `https://birmensdorfer.ch/getroffen/`

#### Scenario: Citation of another page is removed
- **GIVEN** the model cites a page in a paragraph that is not one of the story's sources
- **WHEN** the edition is published
- **THEN** the paragraph shows neither the citation nor its address

### Requirement: One story is the lead
The edition's lead story SHALL be the kept regional story the model rated most uplifting; a tie goes
to the region that comes first in section order.

#### Scenario: Highest rated story leads
- **GIVEN** kept stories rated 3 (Birmensdorf), 5 (Hungary) and 5 (Ukraine)
- **WHEN** the edition is published
- **THEN** the Hungary story is the lead

### Requirement: An edition is published when it has news
An edition SHALL be published, and numbered, when at least one regional story is kept. A region whose
request fails after one retry SHALL be left out. When no regional story is kept, the edition SHALL be
marked failed and keep no stories.

#### Scenario: One region fails
- **GIVEN** the model fails twice for the Ukraine request and answers the others
- **WHEN** the edition is made
- **THEN** it is published without a Ukraine section

#### Scenario: Nothing usable
- **GIVEN** the model fails for every request
- **WHEN** the edition is made
- **THEN** the edition is marked failed and the front page says today's edition could not be printed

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
