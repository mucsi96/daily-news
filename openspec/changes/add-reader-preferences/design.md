# Design

## Context

See proposal.md for why. The current shape that this change cuts across:

- **One paper.**
  - `editions` has `UNIQUE(date)` and a global `UNIQUE(number)`.
  - Every query in `editions/store.rs` and `generation/store.rs` (latest, by date, status, the 30-day
    and "On this day" repeat history, numbering) reads all editions.
- **Auth.**
  - `auth.rs` has two unit extractors, `ReadEditions` and `ManageEditions`.
  - Both check the scope and role and throw the claims away. Nothing on the server knows who is calling.
- **Generation.**
  - `generation::make` always researches the seven `REGIONS` plus "On this day".
  - `prompts::region` and `prompts::on_this_day` are pure functions of section and date.
- **Schedule.**
  - `schedule::run` loops over one decision, `plan::next_action(now, schedule, today_status, tried)`,
    for the single edition of the day.
  - `plan` is unit-tested. The pod runs with `EDITION_SCHEDULE=manual`.
- **Client.**
  - There is no router: `App.tsx` matches `window.location.pathname` for `/` and
    `/editions/<date>`.
  - The header is a three-column grid: tagline, nameplate, "Birmensdorf edition".
  - The client does not read the profile yet. The gateway serves `/oauth2/userinfo`
    (`{ email, additionalClaims: { name } }`), and `signIn` in `test/auth.ts` already stands in for it.
- **Language.**
  - Everything is English: `INSTRUCTIONS` in `prompts.rs` asks for "plain British English" and dates
    like "on 16 December".
  - The server's `Section::name` gives English names.
  - `index.html` has `lang="en"`, and `dates.ts` formats with `en-GB`.
  - UI copy is inline in the components, and `DESIGN.md` quotes it.
- **Identity.**
  - Production tokens come from Entra ID.
  - The mock OIDC provider issues `sub` = the test user (`owner`, `reader`) but the same `oid` for
    everyone.

## Goals / Non-Goals

**Goals:**
- A reader is identified on the server. Every edition query and every write is scoped to that reader.
- Settings live on the server, next to the reader, so the morning schedule can use them without a browser.
- The fixed lists of regions and topics live in one place, the server, and the client renders what
  the API returns.

**Non-Goals:**
- Sharing research between readers whose settings match. It is an optimisation for later, if costs call
  for it.
- Hard topic filtering, topic tags on stories, or showing topics on the page.
- Free-text regions or topics, reordering sections, or per-region recency windows.
- Changing who may start an edition by hand. It still needs `manageEditions`.
- Sign-out or other profile menu items.
- A language setting, translating earlier editions, or an i18n library. The paper is Hungarian only, so
  strings stay inline where they are used.
- Translating the prompts themselves. The instructions stay in English, which the model follows best,
  and only ask for Hungarian output.

## Decisions

### The paper is Hungarian: prompts ask for it, the frame is translated in place

- **Prompts.** `INSTRUCTIONS` changes from British English to Hungarian:
  - "You research and write Daily News … in plain, natural Hungarian";
  - "Write every story in Hungarian, even when its sources are in another language";
  - dates in Hungarian form, such as "december 16-án", never a weekday or "tegnap".

  The length limits stay the same: 90/140 characters and 180 words. Hungarian words are longer and
  fewer, so a story's printed length stays about the same. Step 1.2 checks this with the full-edition
  page count.
- **Names on the server.** `Section::name` returns Zürich, Svájc, Európa, Világ, Magyarország, Ukrajna and
  "Ezen a napon". The topic names are Hungarian (below). Old editions get the new section names at read
  time, because names are never stored.
- **Client.**
  - `index.html` gets `lang="hu"`. It drives `hyphens: auto` and screen readers' pronunciation.
  - `dates.ts` formats with `hu-HU`: "2026. december 21., hétfő" and "2026. január 1.".
  - Every string in `App.tsx`, `notices.tsx`, `FrontPage.tsx`, `EditionPage.tsx`, `Newspaper.tsx` and
    `Story.tsx` is translated inline. These are the agreed texts:

    | English | Hungarian |
    | --- | --- |
    | Stories worth waking up for | Hírek, amelyekért érdemes felkelni |
    | Birmensdorf edition | Birmensdorfi kiadás |
    | Setting the type… | Szedik a lapot… |
    | No. N | N. szám |
    | Good news only | Csak jó hírek |
    | Print | Nyomtatás |
    | Editions (nav) | Számok |
    | Previous / Next edition | Előző szám / Következő szám |
    | Sources | Források |
    | On this day | Ezen a napon |
    | Print today's edition / Try again | Mai szám elkészítése / Újrapróbálás |
    | Today's edition is still at the printer. | A mai szám még a nyomdában van. |
    | Today's edition could not be printed. | A mai számot nem sikerült kinyomtatni. |
    | Today's edition could not be started. | A mai szám készítése nem indult el. |
    | No edition has been printed yet. | Még nem jelent meg szám. |
    | The latest edition could not be loaded. | A legfrissebb számot nem sikerült betölteni. |
    | This edition could not be loaded. | Ezt a számot nem sikerült betölteni. |
    | There is no edition for <date>. | Erre a napra nincs szám: <date> |
    | Read the latest edition | A legfrissebb szám |
    | There is no such page in this paper. | Ilyen oldal nincs a lapban. |
    | Footer | Nyilvános forrásokból gyűjtötte és írta egy MI-modell. Minden cikk megnevezi a forrásait. / Készült: <date time> |

    "Erre a napra nincs szám: <date>" avoids Hungarian case suffixes on a formatted date, which
    depend on the number.
  - The nameplate "Daily News" stays: it is the paper's name, not copy.
- **Docs.**
  - `DESIGN.md` quotes the Hungarian copy and `lang="hu"`.
  - `openspec/config.yaml`'s project context says the paper is in Hungarian.
  - `README.md` says the stories are written in Hungarian.

Alternative considered: **an i18n library with message catalogues.** It has one language and no
switcher, so it is YAGNI. Inline Hungarian strings keep each component readable, and the `ui` tests find
elements by those same names.

### A reader is a row, keyed by the token's `sub`

The server identifies a caller by the access token's `sub` claim.

- **Entra:** `sub` is stable and unique per user for one application. Here it is always this API's
  audience.
- **Mock:** the mock provider gives each test user a different `sub`, so per-reader tests work with
  the existing `getAccessToken` and `getReaderAccessToken`.

Alternatives considered:
- **`oid`, falling back to `sub`.** `oid` is Entra's tenant-wide user id, and it is the better key
  when several apps share users. But the mock gives every user the same `oid`, so readers could not be
  told apart in tests without changing the mock image. Daily News has one API, so `sub` loses nothing.
- **Settings in the browser (localStorage).** The 05:00 schedule has no browser, and the reader's
  settings must shape that edition.

### `Reader` extractor replaces the role extractors

`auth.rs` keeps the token check. `Auth::authorize` now returns the parsed claims (`sub`, `roles`)
instead of `()`.

A new extractor in `readers/mod.rs`:

```rust
pub struct Reader { pub id: i64, pub may_manage: bool }
```

- It requires `readEditions` and gets `sub`.
- It takes a pooled connection only for the call to `store::register(conn, sub, may_manage)`, which
  returns the reader's id. This is one upsert:
  - insert the reader if `sub` is new;
  - set `last_seen_at = now()`.
  - When the caller has `manageEditions`, `sub` is new and an unclaimed reader exists (see "Migration"),
    it claims that reader instead of inserting a new one. The `UPDATE … SET subject = $sub WHERE
    subject IS NULL` runs in the same transaction.
- A token without `readEditions` gets 403 before any database access, as before.

A second extractor, `Manager(Reader)`, rejects with 403 unless `may_manage`. It replaces
`ManageEditions`. `ReadEditions` is replaced by `Reader`.

Every `/api` request a reader makes counts as "using the paper". This is the `last_seen_at` the
schedule's 30-day rule reads. The extra write per request is fine for a handful of readers.

Alternatives considered:
- **Keep the unit extractors and read the claims again in each handler.** That decodes the token
  twice, and any handler could forget to scope by reader.
- **A middleware that inserts the reader id into request extensions.** That is less explicit than an
  extractor, and project rules prefer extractors.

### Data model

There are two forward-only migrations, one for each slice that needs it. The first, `add_readers`, comes
with the reader-scoped editions:

```sql
CREATE TABLE readers (
    id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    -- The token's sub. NULL only for the one reader that holds the editions
    -- printed before readers existed, until a manager claims it.
    subject text UNIQUE,
    last_seen_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX readers_one_unclaimed_idx ON readers ((subject IS NULL)) WHERE subject IS NULL;

INSERT INTO readers (subject) SELECT NULL WHERE EXISTS (SELECT 1 FROM editions);

ALTER TABLE editions ADD COLUMN reader_id bigint REFERENCES readers (id) ON DELETE CASCADE;
UPDATE editions SET reader_id = (SELECT id FROM readers WHERE subject IS NULL);
ALTER TABLE editions
    ALTER COLUMN reader_id SET NOT NULL,
    DROP CONSTRAINT editions_date_key,
    DROP CONSTRAINT editions_number_key,
    ADD UNIQUE (reader_id, date),
    ADD UNIQUE (reader_id, number);
```

The settings are columns on the reader. Each settings step adds its own migration:

| Step | Migration | Adds |
| --- | --- | --- |
| 4.1 | `add_on_this_day_setting` | `on_this_day` |
| 4.2 | `add_region_settings` | `regions` |
| 4.3 | `add_topic_settings` | both topic arrays and their check |

Every default is the whole paper, so existing readers keep today's edition. Taken together, the three
migrations do this:

```sql
ALTER TABLE readers
    ADD COLUMN on_this_day boolean NOT NULL DEFAULT true,
    ADD COLUMN regions text[] NOT NULL
        DEFAULT '{birmensdorf,zurich,switzerland,europe,world,hungary,ukraine}'
        CHECK (cardinality(regions) > 0),
    ADD COLUMN preferred_topics text[] NOT NULL DEFAULT '{}',
    ADD COLUMN excluded_topics text[] NOT NULL DEFAULT '{}',
    ADD CHECK (NOT (preferred_topics && excluded_topics));
```

- **Arrays, not a join table.** The values come from fixed lists and are always read and written
  whole.
- **Validated in Rust.** The keys are checked when the settings are parsed (below). The table checks
  only what holds for any value: at least one region, and no topic both preferred and excluded.
- **Keys are stable `snake_case` strings**, as for sections, so renaming a topic's label never
  migrates data.
- **The repeat index still works.** `story_sources(url)` is still the lookup. The history queries add
  a join filter on `editions.reader_id`.

### The fixed lists, and parsing settings

`readers/settings.rs` holds the lists and the parsing logic. It is pure.

- **`TOPICS`.** A `const` array of `Topic { key, name }`, in Hungarian alphabetical order. "Sz" sorts as
  its own letter after "S", and "Ű" after "U". The order is written by hand, so neither side needs a
  collation library. There are twenty entries:
  - `animals` "Állatok"
  - `health` "Egészség és orvoslás"
  - `human_interest` "Emberi történetek"
  - `energy` "Energia"
  - `construction` "Építőipar és építészet"
  - `food` "Étel és ital"
  - `business` "Gazdaság és üzlet"
  - `technology` "Informatika és technológia"
  - `charity` "Jótékonyság és önkéntesség"
  - `environment` "Környezet és természet"
  - `transportation` "Közlekedés"
  - `community` "Közösség"
  - `arts` "Művészet és kultúra"
  - `education` "Oktatás"
  - `sports` "Sport"
  - `entertainment` "Szórakozás"
  - `science` "Tudomány"
  - `travel` "Utazás"
  - `space` "Űrkutatás"
  - `cities` "Városok és lakhatás"

  The choice is based on the IPTC Media Topics top level and common news-app sections, keeping the
  ones a good-news paper uses. Crime, disaster, conflict, politics, religion and weather are left out.
  The general prompt already steers away from the first three.
- **Regions.** They are the existing `REGIONS` and `Section` names.
- **`Settings { regions: Vec<Section>, preferred: Vec<&'static Topic>, excluded: Vec<&'static Topic>,
  on_this_day: bool }`.** This is the domain type.
  - `TryFrom<SettingsBody>` (`rust-serde`'s `try_from`) rejects an unknown region or topic key, no
    region, or a topic that is both preferred and excluded. Any rejection is a 400.
  - It removes duplicate keys and sorts regions into section order.
  - It is unit-tested (table-driven), because it is the boundary between untrusted input and stored
    data.

### Settings API

`readers/mod.rs` routes, both on the `Reader` extractor:

- `GET /api/settings`:
  ```json
  {
    "regions": [{ "key": "birmensdorf", "name": "Birmensdorf", "on": true }, …],
    "topics": [{ "key": "animals", "name": "Animals", "preference": "neutral" }, …],
    "onThisDay": true
  }
  ```
  Regions come in section order and topics alphabetically. The client renders exactly this, so the
  lists are not repeated in TypeScript.
- `PUT /api/settings`. The body is
  `{ "regions": ["zurich"], "preferredTopics": ["sports"], "excludedTopics": [], "onThisDay": false }`.
  - It replaces the reader's settings and answers with the `GET` shape.
  - Invalid settings are a 400 `{"error":"Bad request"}`. The JSON body is read through a new `Json`
    wrapper in `extract.rs`.
  - A full replace keeps the server free of patch logic.
  - The client serializes its saves (below), so a quick series of changes cannot arrive out of order.

### Editions are scoped to the reader

- `editions/store.rs` (`status_on`, `latest_published`, `published` with previous/next) and
  `generation/store.rs` (`start`, `publish`'s next number, `regional_sources_before`,
  `past_stories_before`) all take `reader_id`.
- `start` inserts `(reader_id, date)` with `ON CONFLICT (reader_id, date) DO NOTHING`.
- `publish` numbers with `max(number) WHERE reader_id = $1`. Numbers stay gap-free per reader, as
  editions are only made for today.
- `fail_generating` (startup) still fails every edition left being made, for all readers.
- The handlers take `Reader` and pass `reader.id`. An edition of another reader is simply not found
  (404), so the API never reveals that it exists.

### Generation reads the settings when it starts

- `generation::run(date, reader_id, pool, openai)` and the `generate` handler load the reader's
  `Settings` with `readers::store::settings(conn, reader_id)` right after `store::start`.
- They pass the settings to `make`. A change made while an edition is being made applies to the next
  one.
- `make` builds prompts only for `settings.regions`, plus `on_this_day` when it is on.
- `selection::select` does not change. It already places what it is given and drops empty sections.
  The "On this day" column is optional there.

### Topic preferences are a soft instruction in each request

- `prompts::region(region, date, &settings)` and `prompts::on_this_day(date, &settings)` append at
  most two sentences to the request's input:
  - Preferred topics: "The reader especially enjoys stories about these topics: Sport and Informatika és
    technológia. Favour them when they are as good as the others, but keep good stories on other topics
    too."
  - Excluded topics: "The reader does not want stories mainly about these topics: Építőipar és
    építészet. Avoid them, and choose one only when nothing else fits."
  - Topic names are given in Hungarian, as the reader sees them. The model understands them, and one
    name per topic keeps the list in one place.
  - With every topic Neutral, nothing is appended, so the request is exactly today's.
- The instructions constant does not change, so the shared rules stay one reviewed text.
- The mock OpenAI already records each request, so `api` tests assert on the input text.
- Pure; unit-tested for the joining of names ("A", "A and B", "A, B and C") and for adding nothing
  when no topic is set.

Alternatives considered:
- **Tag every story with topics from the fixed list (enum in the structured output) and drop or
  re-rank in `selection`.** This is reliable for a hard ban. But the agreed behaviour is "strongly
  avoided", not "never printed". It would add schema, storage and selection rules, and an excluded
  topic would still cost a researched story slot. The prompt handles avoidance before the story is
  written.
- **A separate ranking request after research.** It doubles the model calls for a soft preference.

### Schedule: one round over the active readers

- `plan::next_action` stays as it is: one reader's decision, already unit-tested.
- A new pure function, `plan::next_round(now, schedule, readers: &[ReaderDay]) -> Round { start:
  Vec<i64>, wake_at: Option<Timestamp> }`. A `ReaderDay` is a reader's id, `last_seen_at`, today's
  status and the times the schedule already tried today.
  - It leaves out readers not seen in the last 30 days, so the activity rule is unit-tested with the
    rest.
  - It applies `next_action` to each remaining reader.
  - It collects those to start, in id order, and the earliest `WaitUntil`. With no readers, it returns the
  next day's run time, so a reader who becomes active is picked up by the next morning run.
  `Stop` (manual) yields no starts and no wake.
- `schedule::run`:
  - reads the claimed readers (`subject IS NOT NULL`) with `last_seen_at` and today's status;
  - keeps `tried` per reader in a `HashMap` that is cleared when the date changes;
  - runs `generation::run` for each reader in `start`, one after another;
  - then sleeps until `wake_at`.
- Starting one at a time keeps at most eight OpenAI requests in flight. One reader's failure is
  logged and does not stop the round.

Alternative considered: **a schedule task per reader.** Tasks would need to be started and stopped as
readers come and go, and they would all fire at 05:00 at once.

### Client

- **Routing.** `App.tsx` gains `/settings`.
- **Header.** A `ProfileMenu` sits in the header's right column under "Birmensdorfi kiadás", hidden in
  print (`print:hidden`, like the other controls).
- **`profile/`.**
  - `useProfile()` is a TanStack query on `/oauth2/userinfo`, with `staleTime: Infinity`. The name is
    `additionalClaims.name`, else `email`.
  - The initials are the first letter of the first and last word.
  - `ProfileMenu` uses shadcn `DropdownMenu`. The trigger is a round button with the accessible name
    "Profilmenü" showing the initials. The content shows the name (`DropdownMenuLabel`) and a
    "Beállítások" item rendered as a link to `/settings`.
  - When the profile cannot be loaded, the button shows a generic person glyph and the menu still
    offers "Beállítások".
- **`settings/`.**
  - `useSettings()` is a query (`["settings"]`). `useSaveSettings()` is a mutation with
    `scope: { id: "settings" }`, so saves run in order.
  - Each change sets the query data optimistically, sends the full settings, and on error restores the
    previous data and shows an error message. On success it announces "Mentve".
  - `SettingsPage` is a page with the heading "Beállítások", a "Vissza az újsághoz" link to `/`, and
    three `fieldset`s with legends, styled as newspaper sections (rules, small caps legends, DESIGN.md
    type):
    - **"Régiók":** shadcn `Checkbox` + `Label` per region. The last checked one is `disabled`.
    - **"Témák":** one row per topic, a shadcn `RadioGroup` whose accessible name is the topic name,
      with "Előnyben", "Semleges" and "Kizárva" radios. On wide screens the rows sit in two columns.
    - **"Ezen a napon":** a shadcn `Switch` labelled "Ezen a napon rovat".
  - A `role="status"` line announces "Mentve". A `role="alert"` says "A módosítást nem sikerült
    menteni."
- **New shadcn components:** `dropdown-menu`, `checkbox`, `radio-group`, `switch` and `label`, themed
  by `design/shadcn-theme.css`. No hard-coded colours.

### Testing

Following the `testing` skill:

- **`test/db.ts`:**
  - `createReader({ subject, regions?, preferredTopics?, excludedTopics?, onThisDay?, lastSeenAt? })`
    returns `{ id }`. Subjects are `owner` and `reader`, the mock's users.
  - `createEdition` takes an optional `reader` (default: the `owner` reader, created on demand) and
    numbers per reader.
  - `getEditionStatus(date, subject = "owner")`.
  - `resetState` already truncates every table.
- **`ui` tests** cover the reader-settings scenarios (the profile menu, defaults, each kind of
  change, the disabled last region, saving fails by pausing the server container after the page
  loaded). They also cover per-reader reading ("Another reader's edition is not shown", "Numbers count
  the reader's own editions", "Another reader's date") and the reading half of "Change after
  publishing".
- **`api` tests** cover what the UI cannot show:
  - the token and role rejections and invalid settings on `/api/settings`;
  - "Another reader's edition is not returned";
  - the recorded OpenAI requests for "Only the reader's regions", "On this day switched off",
    "Preferred and excluded topics in the request" and "No preferences";
  - "Another reader's edition does not block", and the per-reader repeat rules;
  - adopting the editions printed before the upgrade. That is arranged with an unclaimed reader
    (`subject` NULL) through `db.ts`, then reading as the `reader` user and then as `owner`.
- **Unit tests** cover `Settings` parsing, the topic sentences in `prompts`, and `plan::next_round`.

## Risks / Trade-offs

- **Hungarian's long compound words in justified columns.** Without hyphenation they leave wide gaps,
  and a full edition could overflow four pages → `lang="hu"` turns on the browser's Hungarian
  hyphenation. Step 1.2 reruns the four-page check with Hungarian text at maximum length, and tunes
  print spacing if needed.
- **The model's Hungarian may read like a translation**, or keep German place names untranslated → the
  instructions ask for natural Hungarian. The owner reviews the first Hungarian editions in production
  (step 5.1), and wording is adjusted in a prompt change if needed.
- **Mixed-language archive.** Older editions are English inside a Hungarian frame → accepted. They are
  history, and nothing is lost.
- **OpenAI cost grows with each active reader** (up to eight web-search requests each per morning)
  → the 30-day activity rule stops editions for readers who stopped reading, and only enabled regions
  are researched. Sharing research between readers is a later optimisation.
- **A morning round takes longer with more readers** (editions are made one after another) → a few
  readers at a few minutes each still finish well before breakfast. Concurrency can be raised later
  if needed.
- **The wrong person claims the old editions** if a different manager signs in first after the deploy
  → only `manageEditions` holders (the owner) can claim them. The owner opens the paper right after
  the deploy.
- **A soft topic preference is not guaranteed** → that is the agreed behaviour. The request text is
  tested, and the effect is checked on production editions after release.
- **`sub` would change if the API's app registration were replaced** (Entra's `sub` is per
  application) → the reader would start fresh. The row could be re-keyed by hand. Accepted for a
  personal paper.
- **A reader newly active during the day waits for the next morning run** (the schedule sleeps until
  its next wake) → a manager can print today's edition by hand. Acceptable.
- **A write on every API request** (`last_seen_at`) → negligible at this scale.

## Migration Plan

1. The migration runs at server start. Existing editions go to an unclaimed reader with default
   settings. The schedule skips unclaimed readers.
2. After the deploy, the owner opens the paper. Their first request claims the editions, and the front
   page shows the same latest edition and number as before.
3. Verify in production:
   - the owner sees their earlier editions;
   - `/settings` shows the defaults;
   - after the owner changes a setting, the next morning edition follows it.
4. **Rollback.** Migrations are forward-only. Rolling back the image after the migration would fail
   on the old code's `UNIQUE(date)` assumptions only when two readers have an edition on the same
   date. Roll back the same day, before a second reader is active, or fix forward.
