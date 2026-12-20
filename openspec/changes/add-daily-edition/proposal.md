# Proposal

## Why

I want to start the day with good news I can trust: a short newspaper of inspiring, motivating or
funny stories from where I live (Birmensdorf, Zurich, Switzerland), from Europe and the rest of the
world, and from where my heart is (Hungary, Ukraine), plus a few stories from the past. Regular news sites are mostly bad
news and not in one place. An LLM that searches the web can find and write up such stories every
morning, but only if every story stays tied to the real sources it came from. Daily News has no
code yet, so this first story also brings up the API, the web app and their hosting.

## What Changes

- New Rust API (`server/`): Axum on Tokio, PostgreSQL through Diesel, deployed to the platform
  Kubernetes cluster as the delivery skill describes.
- New React web app (`client/`) that shows an edition as a newspaper front page: nameplate, folio
  line with date and edition number, a lead story, one section per region and an "On this day" box.
  Readers move between earlier editions by date.
- A print stylesheet that turns the edition into a black-and-white newspaper page (A4, columns,
  black on white), so it prints well on a laser printer, and a Print button.
- Daily generation inside the API: every morning at 05:00 (Europe/Zurich) it researches each section
  with OpenAI's web search and has the model write the stories in English as structured output. The
  server keeps only stories whose sources the search really returned, that are recent enough and that
  earlier editions haven't already told, and stores each story with its sources.
- "On this day": three interesting, funny or inspiring events that happened on this calendar day in
  an earlier year, each with its year and sources.
- A failed or missing edition can be started again from the web app.
- Platform work outside this repo:
  - `p07`: register Daily News at `news.<dns zone>`: database schema, Key Vault and secrets
    (including the OpenAI API key), app registrations with the `readEditions` and `manageEditions`
    roles, forward auth, static website storage, the database backup entry, the PostgreSQL shell and
    the Observatory inventory.
- Out of scope: images, languages other than English, email or push delivery, personalisation, and
  news sources other than OpenAI web search (AskNews is a possible later source; Ground News has no
  public API).

## Capabilities

### New Capabilities

- `edition-reading`: reading editions in the web app: the latest edition on the front page, an
  edition by date, moving to the previous and next edition, sections, lead story, sources, and the
  states for no edition yet, an edition being made and a failed edition.
- `edition-printing`: printing an edition as a black-and-white newspaper page.
- `edition-generation`: making an edition: researching each region's section with web search,
  writing the stories, checking their sources, recency and repeats, storing them, numbering the
  edition, and starting it by hand.
- `on-this-day`: choosing and writing the stories from the past for an edition's calendar day.
- `edition-schedule`: making each day's edition automatically every morning, with retries.

### Modified Capabilities

None. There are no existing specs.

## Impact

- New code: `server/` (Rust, Axum, Tokio, Tower, Diesel, Serde, reqwest), `client/` (React, Vite,
  TanStack Query, shadcn/ui), `test/` (end-to-end, with a mock OpenAI container), plus `.github/`
  and `scripts/` from the delivery skill templates.
- New external dependency: the OpenAI API (Responses API with the web search tool and structured
  output). It is paid per use; one edition is eight model calls with web search.
- Other repositories: `p07` (infrastructure as code). The OpenAI API key is stored by hand in the
  platform Key Vault as `daily-news-openai-api-key`.
