# Proposal

## Why

Every edition today is made the same way: seven fixed regional sections, an "On this day" column, and no
say in what the stories are about. Readers want a paper that leans towards what they care about (sports,
charity, construction, transportation, IT, …), keeps away from topics they don't want in the morning,
covers only the regions they follow, and can leave out "On this day". Everyone who reads the paper has
their own taste, so each signed-in reader gets their own settings and their own edition. The owner also
wants the paper in Hungarian instead of English.

## What Changes

- **A Hungarian paper.** **BREAKING** (language of the published text):
  - Every new story (headline, deck, paragraphs) is written in Hungarian.
  - The page around the stories is Hungarian too: section names (Zürich, Svájc, Európa, Világ,
    Magyarország, Ukrajna, "Ezen a napon"), dates ("2026. december 21., hétfő"), the folio line
    ("3. szám", "Csak jó hírek"), "Források", buttons, links and notices, with `lang="hu"`.
  - The nameplate "Daily News" stays.
  - Editions already printed keep their English stories.
- **Profile menu.** The page header gets a "Profile menu" button showing the signed-in reader's initials.
  It opens a menu with the reader's name and a "Settings" item.
- **Settings page** (`/settings`), for every reader with the `readEditions` role. Each change is saved as
  soon as it is made:
  - **Regions**: switch each of the seven regional sections (Birmensdorf, Zurich, Switzerland, Europe,
    World, Hungary, Ukraine) on or off. At least one stays on.
  - **Topics**: a fixed list of twenty topics with Hungarian names (for example Sport, Jótékonyság és
    önkéntesség, Építőipar és építészet, Közlekedés, Informatika és technológia). Each topic is Előnyben
    (preferred), Semleges (neutral) or Kizárva (excluded).
    - Preferred topics are favoured, but other topics still appear.
    - Excluded topics are strongly avoided: they are printed only when nothing else in a section fits.
  - **On this day**: switch the column on or off.
  - A new reader starts with every region on, every topic Neutral and "On this day" on, which is the
    paper as it is today.
- **One edition per reader.** **BREAKING** (data model and API meaning):
  - Editions, their numbers, browsing and the "not told before" rules belong to one reader.
  - The edition API returns only the caller's own editions.
  - Starting an edition by hand starts the caller's own edition.
  - The editions printed so far are kept and go to the first reader with the `manageEditions` role who
    signs in after the upgrade.
- **Research follows the reader's settings.**
  - Only the reader's chosen regions are researched.
  - "On this day" is researched only when it is on.
  - Every request tells the model which topics to prefer and which to avoid.
  - The server's source, recency, length and repeat rules stay the same.
- **The schedule makes an edition for every reader each morning**, one after another, with the same
  retries and catch-up per reader. To keep OpenAI costs bounded, a reader who has not opened the paper
  for 30 days gets no morning edition until they come back.

## Capabilities

### New Capabilities

- `reader-settings`: the profile menu, the settings page, and what can be set: regions, topic
  preferences and the "On this day" switch. Also covers their defaults, the rules a valid setting
  follows, and who may read and change them.

### Modified Capabilities

- `edition-generation`:
  - Stories are written in Hungarian.
  - An edition is made for one reader, from that reader's regions and topic preferences.
  - Starting by hand starts the caller's edition.
  - The repeat rule looks only at that reader's editions.
- `edition-reading`:
  - The page is in Hungarian.
  - The front page, edition numbers, editions by date and browsing cover only the signed-in reader's
    own editions.
  - The header gets the profile menu.
- `edition-schedule`: the morning run, its retries and the catch-up happen for every reader seen in the
  last 30 days.
- `on-this-day`:
  - The column's stories are written in Hungarian.
  - The column is researched only when the reader has it on.
  - Repeats are checked against that reader's editions.

- `edition-printing`:
  - The controls have Hungarian names, and the profile menu is hidden in print.
  - A full edition of Hungarian stories still fits on two sheets.

## Impact

- **Server**
  - The prompts ask for Hungarian. The section names the API returns are Hungarian.
  - A new `readers` module: the readers table, the `Reader` extractor that identifies the caller by the
    token's `sub`, and `GET`/`PUT /api/settings`.
  - The edition queries, generation, prompts and schedule are scoped to a reader.
  - Forward-only Diesel migrations: a `readers` table, and `editions.reader_id` with per-reader
    uniqueness for date and number.
- **Client**
  - Every UI string is in Hungarian, with `lang="hu"` and `hu-HU` dates.
  - A profile menu in the header, from the gateway's `/oauth2/userinfo`.
  - A `/settings` page.
  - New shadcn/ui components: dropdown menu, checkbox, switch, radio group, label.
- **Tests**
  - `test/db.ts` gets `createReader` and a reader on `createEdition`.
  - `api` and `ui` tests for settings, per-reader isolation and the prompts the mock OpenAI receives.
  - Signing in as a second user (`reader`) is already supported by the mock OIDC provider.
- **Cost**
  - OpenAI usage grows with the number of active readers: up to eight researched requests per reader per
    morning.
- **Docs.** The Hungarian copy goes into `DESIGN.md`'s examples, the project context in
  `openspec/config.yaml` and `README.md`.
- **No new infrastructure.** The `readEditions` and `manageEditions` roles keep their meaning. No new
  secrets or deployment settings.
