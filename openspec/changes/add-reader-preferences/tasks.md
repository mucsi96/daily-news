# Tasks

Testing follows the `testing` skill. Every behavior is verified by e2e tests in `test/` against the
Podman test pod:
- `ui` tests in Playwright Test, with role-based locators;
- `api` tests in Vitest, only for what no UI can reach: token and role checks, refusals, other
  readers' data, and the requests the server sends to the mock OpenAI.

State is reset before every test. Each test arranges its data through `db.ts` and the mock OpenAI
helpers in `openai.ts`, and signs in as `owner` (the default) or as `reader` (`getReaderAccessToken`).
Unit tests cover only the complex utilities named below. Each step updates the `api`/`ui` tests its
change breaks, such as `createEdition` now needing a reader.

## 1. Editions belong to a reader

- [ ] 1.1 **Reader-scoped editions.**
  - Add the `add_readers` migration from design.md and regenerate `schema.rs`. This covers the
    `readers` table with the one unclaimed reader holding the existing editions, `editions.reader_id`,
    and the per-reader uniques.
  - Make `Auth::authorize` return the claims, and add the `Reader` and `Manager` extractors in a new
    `readers` module. They register the caller by `sub`, update `last_seen_at`, and let a
    `manageEditions` caller claim the unclaimed reader. They replace `ReadEditions` and
    `ManageEditions`.
  - Scope by `reader_id`: every query in `editions/store.rs` (latest, by date, previous/next, today's
    status), plus `generation/store.rs`'s `start` and the per-reader next number in `publish`.
  - In `test/db.ts`:
    - add `createReader`;
    - give `createEdition` an optional reader, defaulting to `owner`, and number its editions per
      reader;
    - give `getEditionStatus` an optional subject.
  - Test first:
    - `ui`: "Another reader's edition is not shown", "Numbers count the reader's own editions",
      "Another reader's date", and "Owner keeps the earlier editions";
    - `api`: "Another reader's edition is not returned", "Another reader's edition does not block",
      and "A reader without manageEditions does not take them".
  - Verify: the existing suite passes unchanged in meaning.
- [ ] 1.2 **Per-reader repeat rules.** Scope the two history queries `regional_sources_before` and
  `past_stories_before` to the edition's reader. Test first with `api` tests "Another reader's story may
  be told" and "Another reader's event may be told". The model is scripted to return a source that the
  other reader's edition used, and the story is published. Verify that the existing repeat tests
  ("Story told yesterday is dropped", "Same event as last year is dropped") still pass.

## 2. A morning edition for every reader

- [ ] 2.1 **Per-reader schedule.**
  - Add `plan::next_round` and make `schedule::run` do the following:
    - read the claimed readers with `last_seen_at` and today's status;
    - keep `tried` per reader;
    - make the due readers' editions one after another;
    - sleep until the earliest wake.
  - `next_round` is a complex utility. Test it first with table-driven unit tests:
    - "Every reader gets an edition": two readers due at 05:00 both start;
    - an already published reader is skipped;
    - "Inactive reader is skipped": last seen 31 days ago, not started; last seen 29 days ago,
      started;
    - "Only the failed reader is retried" at 05:15;
    - no readers waits for tomorrow's run time;
    - manual means no start and no wake;
    - the earliest wake across readers.
  - Verify: "Interrupted edition" still passes. The pod's schedule is `manual`, so the morning round
    itself is checked in production in 4.1.

## 3. Reader settings

- [ ] 3.1 **Profile menu, settings page and the "On this day" switch.**
  - Server:
    - add the `add_on_this_day_setting` migration;
    - add `GET`/`PUT /api/settings` with only `onThisDay` for now, on the `Reader` extractor, plus the
      `Json` extractor wrapper;
    - make generation load the reader's settings at start and skip the "On this day" request when it
      is off.
  - Client:
    - add the shadcn components `dropdown-menu`, `switch` and `label`;
    - add `ProfileMenu` in the header from `/oauth2/userinfo` (initials, name, "Settings"), hidden in
      print;
    - add the `/settings` route with a "Back to the paper" link and the "On this day" fieldset;
    - save each change at once with optimistic update, rollback, "Saved" status and an error alert.
  - Test first:
    - `ui`: "Open settings from the profile menu", "Settings page leads back to the paper", "Switch off
      On this day", "Change is saved", "Saving fails" (pause the server container after the page
      loaded) and "Each reader has their own settings". For the last one, `signIn` gets an option to
      sign in as the `reader` user;
    - `api`: "Settings need a reader's sign-in" and "On this day switched off" (no `on_this_day`
      request recorded; the edition has no "On this day" section).
  - Verify: "Controls hidden in print" also covers "Profile menu" not being visible in print.
- [ ] 3.2 **Regions.**
  - Add the `add_region_settings` migration.
  - Add `regions` to the settings API and to the `Settings` parsing. The parsing (`try_from`: unknown
    or missing region, duplicates, section order) is a complex utility, so test it first with
    table-driven unit tests.
  - Research only the reader's regions.
  - Add the "Regions" fieldset with shadcn `checkbox`, and disable the last checked region.
  - Test first:
    - `ui`: "Leave out a region", "The last region stays on", "Change after publishing", and the
      regions half of "Default settings";
    - `api`: "Only the reader's regions" (recorded requests and published sections), "Invalid settings
      are refused" for regions, and "One request per region" for a default reader.
- [ ] 3.3 **Topics.**
  - Add the `add_topic_settings` migration and the `TOPICS` list.
  - Add `preferredTopics`/`excludedTopics` to the settings API and parsing (unknown topic; a topic both
    preferred and excluded), with unit tests.
  - Add the topic sentences to `prompts::region` and `prompts::on_this_day`. They are a complex
    utility: test them first with unit tests for joining one, two and three names and for adding
    nothing when every topic is Neutral.
  - Add the "Topics" fieldset with shadcn `radio-group`.
  - Test first:
    - `ui`: "Prefer and exclude topics", "Topic list", and the full "Default settings";
    - `api`: "Preferred and excluded topics in the request", "No preferences", and "Invalid settings
      are refused" for topics.

## 4. Release

- [ ] 4.1 **Verify in production.** After the release with 3.3 is deployed:
  - the owner's first visit claims the earlier editions, and the front page shows the same latest
    edition and number as before;
  - `/settings` shows the defaults;
  - set a few preferred and excluded topics, leave out one region, and check that the next morning
    edition has no section for that region and no "On this day" when it is switched off. The server
    logs show one edition made per active reader.

  Record the findings, with screenshots of the settings page and the next edition, in the PR that
  ticks this box.

## Workflow follow-up

- Archive the change after the last step is merged.
