# Design

## Context

The repo has only the project setup: OpenSpec, the agent skills (`architecture`, `server-stack`,
`testing`, `delivery`) and `DESIGN.md`. The stack and the delivery contract are the same as Film
Tracker's (`mucsi96/film-tracker`), so its `server/`, `test/`, `.github/` and `scripts/` are the
working reference for this change, adapted to the `delivery` templates. Daily News has no browser
extension, no NLP service and no file storage. Its one external system is the OpenAI API.

The platform (`p07`) registers each app: schema, Key Vault, Entra app registrations and roles,
forward auth, static website storage and backup. Film Tracker's `film_tracker.tf` is the template.

## Goals / Non-Goals

**Goals:**

- Every published sentence can be traced to sources that the web search returned in the same model
  call. The server checks this; it does not take the model's word for it.
- The domain rules (which stories to keep, which story leads, section order, edition number, when to
  run) are pure functions with unit tests, and the model calls are a thin shell around them.
- The whole flow, including generation, runs in the Podman test pod against a mock OpenAI, so CI
  never calls the real API.

**Non-Goals:**

- No queue, worker binary or Kubernetes CronJob. One server replica runs the schedule in process.
- No editing of stories, no comments, no per-reader settings.
- No measurement of "how uplifting" a story is beyond the model's own rating.

## Decisions

### Repository layout and modules

```
server/src/
  main.rs lib.rs db.rs error.rs extract.rs auth.rs config.rs health.rs   (as in server-stack)
  editions/        mod.rs (routes), store.rs (queries), view.rs (edition → wire shape)
  generation/      mod.rs (run an edition), openai.rs (client + wire types), prompts.rs,
                   selection.rs (pure keep/drop rules, lead choice), research.rs (one call → candidates)
  schedule/        mod.rs (Tokio task), plan.rs (pure: next run, what to do now)
client/src/
  edition/         EditionPage.tsx, FrontPage.tsx, api.ts, Story.tsx, print.css
test/
  mock_openai/     scripted Responses API, records requests, POST /reset
```

Features are folders (`architecture`). `generation` owns the OpenAI client; nothing else sees its
wire types.

### API surface

All routes are under `/api`, behind forward auth, with JWT validation on every request (`server-stack`).

| Method | Path | Role | Answer |
| --- | --- | --- | --- |
| GET | `/api/editions/latest` | `readEditions` | latest published edition, plus `today: { date, status }` for the notices; 404 body `{today}` when none is published |
| GET | `/api/editions/{date}` | `readEditions` | published edition with `previousDate` / `nextDate`; 404 when that date has no published edition |
| POST | `/api/editions/{date}/generate` | `manageEditions` | 202 and starts the run in a Tokio task; 409 when the date has an edition being made or published; 400 when the date is not today in Zurich |

An edition on the wire: `date`, `number`, `generatedAt`, `lead` (story), `sections: [{ name, stories }]`
in section order, `onThisDay: [story]`. A story: `headline`, `deck?`, `paragraphs: string[]`, `year?`,
`sources: [{ publication, title, url }]`. The front page polls `latest` every 5 s (TanStack Query
`refetchInterval`) only while `today.status` is `generating`.

Restricting `generate` to today keeps the rules simple: recency windows and "On this day" are about
the edition's date, and an edition for a past day would be written from today's web.

### Data model (Diesel migrations, schema `daily_news`)

```
editions        id identity PK, date date UNIQUE, status text CHECK in (generating, published, failed),
                number int NULL UNIQUE (set on publish), started_at, finished_at timestamptz
stories         id identity PK, edition_id FK ON DELETE CASCADE, section text CHECK in
                (birmensdorf, zurich, switzerland, europe, world, hungary, ukraine, on_this_day),
                position int, is_lead bool, rating smallint, year int NULL,
                headline text, deck text NULL, paragraphs text[], UNIQUE (edition_id, section, position)
story_sources   id identity PK, story_id FK ON DELETE CASCADE, position int,
                publication text, title text, url text, published_on date NULL
                index on (url)
```

- `UNIQUE(date)` makes "one edition per day" a database fact. "Try again" deletes the failed row's
  stories and sets it back to `generating` in one transaction, guarded by `status = 'failed'`.
- `number` is assigned on publish as `max(number) + 1` in the publishing transaction. Editions are
  only ever made for today, so numbers follow dates.
- The model's raw answer is not stored. Tracing to the sources is the point, and the sources are
  stored.

### Generation flow

`generation::run(date, deps)` where `deps` holds the pool, the OpenAI client and the clock:

1. Mark the edition `generating` (insert, or flip a failed row).
2. Eight requests in parallel (`futures::join_all`): seven regions and "On this day". Each request is
   retried once on a transport error, a 5xx, a 429 or an answer that doesn't parse.
3. Load the history the rules need: source URLs of regional stories in the last 30 days, and
   `(year, url)` pairs of earlier "On this day" stories.
4. `selection::select(date, candidates, history) -> Edition` (pure): applies the source, length,
   recency, repeat and year rules from the specs, keeps at most two stories per region and three
   from the past, picks the lead, and says `Publish` or `Fail`.
5. One transaction writes the stories and sources and sets `published` + `number`, or sets `failed`.

The pure `select` is the complex utility with table-driven unit tests; the e2e tests cover the flow
through the mock.

### OpenAI: Responses API with web search and structured output

- `POST {OPENAI_BASE_URL}/v1/responses` with `model` (a constant in the server's config), `tools: [{ "type": "web_search" }]`
  (the region requests add an approximate `user_location`: Birmensdorf and Zurich use city Zurich, CH),
  `include: ["web_search_call.action.sources"]`, and `text.format` a strict `json_schema`.
- The schema asks for `stories: [{ headline, deck, paragraphs, rating (1-5), year?, sources: [{ publication, title, url, publishedOn }] }]`.
- **Allowed sources** for a response are the URLs in its `web_search_call` actions' `sources` and the
  `url_citation` annotations of its output text. URLs are compared after normalizing (lowercase
  host, no fragment, no `utm_*` parameters, no trailing slash). A story with any source outside that
  set is dropped. This is the guard against invented facts and sources.
- **Inline citations.** Web search makes the model cite pages inside its text as
  `([site](url))`, even in structured output. Paragraphs keep them as Markdown, but only the links
  to the story's own sources (so only checked addresses), with the source's address; other links
  become their text. The client renders a citation as linked names in parentheses and hides it in
  print, where the "Sources" line already names the pages. Word counts skip citations.
- Prompts live in `prompts.rs` as functions of (region or day, date, window). They say: only use
  facts from the search results; positive, motivating or funny news only; skip politics and
  disasters unless the story is about help or recovery; write plain British English for a morning
  paper; never mention that you are an AI.
- Timeout 120 s per request (web search is slow). The client is one shared `reqwest::Client`.
- Ground News has no public API, and AskNews needs a paid plan, so neither is used now. When a
  second source is added, the "allowed sources" check is where it plugs in.

### Schedule

- `EDITION_SCHEDULE` is required: `HH:MM` (production `05:00`) or `manual` (test pod). The time zone is
  fixed to Europe/Zurich (`jiff` with its bundled tz database, so the distroless image needs no
  zoneinfo).
- `schedule::plan::next_action(now, schedule, today_edition, attempts) -> Action` (pure, unit tested,
  including the DST change days) decides: start now, retry at T, or sleep until the next day's time.
- On startup, after migrations, editions still `generating` are set to `failed` (one replica, so any
  such row was interrupted). Then the schedule task starts and catches up if today has no edition
  and the time has passed.
- The schedule calls the same `generation::run` as the endpoint, which is how e2e tests cover the run
  itself. The decision of when to run is covered by unit tests.

### Client

- Routes: `/` (front page: latest edition + notices) and `/editions/:date`.
- Layout and type follow `DESIGN.md`: nameplate, folio line, lead story, sections as `<section
  aria-labelledby>` regions, stories as `<article>` with the headline as `h3`, CSS multi-column body.
  Fonts are self-hosted `@fontsource` packages.
- Print: `print.css` (`@media print`, `@page A4`, black on white, 4 columns, controls hidden with a
  `print:hidden` utility). The Print button calls `window.print()`.

### Configuration

| Variable | Source in production | Test pod |
| --- | --- | --- |
| `db-url`, `db-username`, `db-password` | Key Vault | env |
| `api-client-id`, issuer | Key Vault / chart | mock OIDC |
| `openai-api-key` | Key Vault (`p07` app secret) | any string |
| `OPENAI_BASE_URL` | `https://api.openai.com` (deploy.sh) | mock OpenAI |
| `EDITION_SCHEDULE` | `05:00` (deploy.sh) | `manual` |

Every value is required; the server does not start without it (`delivery`).

### Testing

Per the `testing` skill:

- `ui` tests (Playwright) for every reading, printing and "start an edition" scenario. Data is
  arranged with `db.ts` (`createEdition({ date, status, stories })`); generation scenarios arrange the
  mock with `openai.ts` (`scriptRegion("hungary", {...})`, `failRegion`, `failAll`) and check the page.
- Print tests use `page.emulateMedia({ media: "print" })` for visibility and colors, and `page.pdf()`
  plus `pdf-parse` for page count and printed text.
- `api` tests only for token and role rejections, the 409 and 400 on `generate`, the request bodies
  the mock recorded (web search on, region, date, window, English) and the absence of raw output.
- Unit tests: `selection::select`, URL normalization, `schedule::plan::next_action`.

### Work in other repositories

`p07` (`daily_news.tf`, from `film_tracker.tf` without volumes or the excluded route): schema
`daily_news`; `setup_app_base` with app secret `openai-api-key` from the platform Key Vault secret
`daily-news-openai-api-key`; `register_api` with roles `readEditions` and `manageEditions` and
workload identity `daily-news-api-workload-identity` in namespace `daily-news`; `register_web`;
static website; forward auth; `db-url`/`db-username`/`db-password`; a `backup.tf` entry for the
schema; `scripts/postgres_shell.sh`; the Observatory inventory.

## Risks / Trade-offs

- [The model still distorts a fact from a real source] → Stories link their sources, the prompt
  forbids facts not in the results, and the footer says it is written by AI. A check that a sentence
  matches its source is out of scope.
- [Little good news is found for Birmensdorf] → Its window is 14 days, and an empty section is
  omitted rather than padded.
- [OpenAI changes the Responses API or web search output] → The client parses only the fields it
  needs; a parse failure fails that request, which is retried and then left out. The production
  check in the last group catches drift.
- [Cost] → Eight calls with web search per day, plus at most two retries. The model name is
  one constant in the server's config, so a cheaper model is a one-line, reviewed change.
- [The schedule runs in the server] → Only one replica is deployed. Two replicas would be safe
  anyway because `UNIQUE(date)` lets only one run start.
- [A full edition does not fit on one sheet] → At the generation's maximum lengths, two pages need
  type below 7.5pt, too small to read on paper. The goal is two sheets (four pages) at 8pt; most
  editions are shorter.
- [Print layout differs between browsers] → The print tests run in Chromium, and the owner prints
  from Chrome. The page count test keeps the four-page goal honest.

## Migration Plan

New app, nothing to migrate. Rollout follows the task groups: the read-only paper is deployed first
with data from the tests only, then generation by hand, then the schedule. Rollback is redeploying
the previous `server-<N>` and `client-<N>` releases; migrations are forward-only and additive.
