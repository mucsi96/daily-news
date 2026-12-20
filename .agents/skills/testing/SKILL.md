---
name: testing
description: Daily News's testing strategy, based on the Testing Trophy. Behavior is tested e2e against the Podman test pod (`podman kube play`), with state reset before every test, and the only other tests are unit tests for complex utilities. Use before writing, reviewing or planning tests anywhere in the repo, whether React client, Rust server or the suite in test/. Covers the e2e harness (Playwright Test for `ui` tests, a few Vitest `api` tests only for what the UI can't reach, fixtures for state reset and sign-in, Node helpers for database and mocks), state reset, arranging data through the database, mock control endpoints, semantic locators and the markup they need, table assertions, unit tests for complex utilities, and what not to test.
---

# Testing: the Testing Trophy

> "The more your tests resemble the way your software is used, the more confidence they can give you." (Kent C. Dodds)

Behavior is tested e2e against the **Podman test pod**. `scripts/pod_up.sh` (see `delivery`) renders
`test/test-pod.yaml` into `test/.pod.yaml` (gitignored) with a pod name per checkout,
`daily-news-test-<checkout directory>`, and starts it with `podman kube play`, so worktrees each run
their own pod side by side. `scripts/pod_down.sh` takes down only that checkout's pod. It runs the server and mock OpenAI images
by the IDs its own build produced (`--iidfile`), not the shared `:test` tags another checkout may have
moved; with `SKIP_BUILD=1` (CI) it keeps the tags. The pod runs the real server image,
PostgreSQL and the built client behind Traefik. Only systems we don't own are mocked:
OIDC and the LLM (OpenAI). CI runs the same pod in its `test-e2e` job. `ui` tests run in Playwright Test,
and `api` tests run in Vitest in Node.

```
        _______________
       /               \
      |  e2e: test pod  |     every feature: through the real system (podman kube play)
      |                 |
       \_______________/
          \  unit   /         only complex utilities: client and server
           \-------/
           [static]           always: TypeScript strict, ESLint, rustc, clippy, Diesel's typed schema
```

There are only two kinds of runtime tests. Every feature is tested through the pod, including its
error and empty states. Unit tests exist only for complex utilities. There are no component tests,
no MSW and no tests against a mounted server.

## Principles

1. **Test every feature e2e, from the user's side.** Assert on what a user or API caller can
   observe: text and roles on screen, URLs, HTTP status and JSON. If a refactor that keeps the
   behavior would break the test, the test is wrong.
2. **Every test starts from a clean, known state.** Reset before each test, then arrange only what
   that test needs. Tests never depend on each other or on their order.
3. **Mock only systems we don't own.** That means the OIDC provider and the external APIs, as
   containers in the pod. Never mock our server, our database, our own modules, React Query, the
   router or shadcn/ui, and don't use MSW.
4. **Don't test other people's code.** React, TanStack Query, Axum, Diesel and shadcn/ui are already
   tested. Test our use of them through behavior.
5. **Specs drive tests.** Each OpenSpec scenario (`#### Scenario:`) maps to at least one test with a
   recognizable name. A scenario with no test is a gap.
6. **Through the UI, not the API.** A behavior the SPA can show is tested in a `ui`
   test, never also in an `api` test. `api` tests are few, and cover only what no UI can reach (see
   "API tests" below).
7. **Semantic markup, semantic locators.** Tests find elements the way assistive technology does,
   by role and accessible name. The markup has to make that possible, so UI code follows the
   `accessibility` skill. When a test can't find something by role, fix the markup, not the test.
8. **Test first.** Use the `tdd` loop in vertical slices: one failing behavior test, then the minimal
   code to make it pass, then refactor. A compile error doesn't count as a red test.

## E2E suite (`test/`)

### Layout

```
test/
  playwright.config.ts   # `ui` tests: Chromium, one worker, baseURL pod.baseUrl
  vitest.config.ts       # `api` tests: Node, one file at a time
  fixtures.ts            # Playwright `test`: resets state before every test, signs the context in
  api-setup.ts           # Vitest beforeEach: resetState()
  pod.ts                 # the pod's addresses, read from .pod.env (written by scripts/pod_up.sh)
  db.ts                  # PostgreSQL: resetState(), createEdition(), ...
  auth.ts                # real access token from the mock OIDC provider, signIn()/signOut()
  app.ts                 # tableData() and other read-by-role helpers
  openai.ts              # the OpenAI mock: reset, scripted answers, the requests it saw
  tests/<feature>.ui.test.ts   # one file per feature or page
  tests/<feature>.api.test.ts  # only what no UI can reach (see "API tests")
  test-pod.yaml  traefik.yaml  traefik-routes.yaml  mock_<system>/ (mock_openai/)
```

`npm test` runs `test:api` (`vitest run`), then `test:ui` (`playwright test`). Both share the pod's
database, so they never run at the same time.

### How it runs

- **One pod, one database, one test at a time.** Playwright runs with `workers: 1`, and Vitest with
  `fileParallelism: false`. Each test is short, and the reset makes every test independent, so it
  doesn't need parallelism.
- **Reset before every test.** `ui` tests import `test` and `expect` from `fixtures.ts`, whose auto
  fixture calls `resetState()`. `api` tests get the same call from `beforeEach` in `api-setup.ts`.
  `resetState()` truncates every table in the `daily_news` schema except Diesel's migration table
  and calls `POST /reset` on every mock. Empty states then need
  no tricks.
- **Opening the app.** `ui` tests drive a real top-level page: `await page.goto("/")`,
  `page.reload()`, and role-based locators on `page`. There is no iframe and no relaxed browser
  security, so CORS, cookies and storage behave as in production.
- **Node-side work is plain imports.** Tests run in Node, so they call `db.ts`, `auth.ts` and mock
  control helpers directly. SQL, tokens and secrets never reach the app's page.
- **Identity.** The `fixtures.ts` `context` fixture calls `signIn(context)`. It gets a real access
  token from the mock OIDC provider, adds it to every `/api/**` request with `context.route` and
  answers `/oauth2/userinfo`, standing in for the gateway. The server still verifies a real JWT.
  `signOut(context)` removes both. `api` tests send the token from `getAccessToken()` in the
  `authorization` header.
- **Ports and addresses.** `test-pod.yaml` sets only container ports, never a `hostPort`. `pod_up.sh`
  publishes Traefik (80), PostgreSQL (5432), mock OIDC (8153) and mock OpenAI (8154) with
  `--publish 127.0.0.1::<containerPort>`, so Podman picks a free host port for each, bound to
  `127.0.0.1` only, and the ports change on every start. It reads them back with `podman port` and
  writes the pod's addresses to `test/.pod.env` (gitignored):
  `POD_NAME`, `BASE_URL`, `DB_PORT`, `OIDC_URL` and `OPENAI_URL`. `pod.ts` reads it and exports `pod`,
  and every helper builds its URLs from `pod`, never from a fixed port. Without the file, the suite
  fails with "Start the test pod with scripts/pod_up.sh". Traefik at `pod.baseUrl` is the only entry
  point to the app. PostgreSQL and each mock's control port are also published on the host, but only
  for the test helpers.
- **CI.** Playwright uses `retries: 2` and `forbidOnly` on CI; Vitest uses `retry: 2` and
  `allowOnly: false`. Playwright keeps a trace and a screenshot of each failed test in
  `test-results/` and writes an HTML report to `playwright-report/`. CI uploads both (`delivery`).
  Read the trace (`playwright-trace` skill) before you re-run anything.

### Writing tests

- **Arrange through the database.** Functions in `db.ts` such as `createEdition({...})` insert
  exactly the rows a test needs. Use readable fixed values: no random data, no fixtures shared
  between tests.
- **Act through the UI.** Never call the API from a `ui` test to save clicks in the flow being
  tested.
- **Assert through the UI first.** When the outcome is persisted but not shown, such as the
  sources stored for a story, read it back with a `db.ts` function (`getStorySources(id)`)
  and compare plain objects with `toEqual`.
- **Lists and tables:** a newspaper page is mostly `article`s inside named `region`s, so assert
  them by role and accessible name. Where a real table appears, `tableData(page.getByRole('table'))`
  returns one object per row, keyed by column header. It reads by role only: `columnheader`, `row` and
  `cell`. Assert the whole table with `await expect.poll(() => tableData(table)).toEqual([...])`,
  which retries until the list settles, instead of checking cells one by one or waiting for a cell
  to disappear first. A function polled this way must not throw, because `expect.poll` fails at once
  on an exception instead of retrying.
- **External systems** are mock containers (`mock_openai/`). Each has `POST /reset` and
  control endpoints that switch it into a scenario, such as `POST /test-failure` or a slow answer.
  When the outgoing request itself is the behavior, the mock records requests, and a helper reads
  them back. Answers are synthetic, written in the shape of real responses. Don't copy a third
  party's articles or other content into the repo.
- **Our own services** in the pod are real. To test one being unavailable, pause its container in
  the test and resume it in `finally`.
- **Time.** Scheduled work is triggered in tests through the same code path the scheduler uses, and
  the date it works for is passed in, so no test waits for a clock or depends on today's date.
- **Print.** The print layout is tested by emulating print media
  (`page.emulateMedia({ media: "print" })`) and asserting what is visible and hidden by role. When
  the printed page itself is the behavior, `page.pdf()` produces it and the test checks its page count
  or text, never pixels.
- **Locators:** follow the `playwright-core` skill's `locator-strategy.md` (decision flowchart) and
  `locators.md`. In short: `getByRole` with the accessible `name` for everything with a role
  (buttons, links, headings, form fields, rows, cells, images, dialogs, options), then `getByLabel`,
  then `getByText` for plain text that has no role (`{ exact: true }` for short text), and
  `getByPlaceholder` only as a yellow flag. Scope by chaining from a parent role, such as
  `page.getByRole('article', { name: /Village fair/ }).getByRole('link', { name: 'Sources' })`. No
  `getByTestId`, CSS or XPath: if no role-based query works, fix the markup (`accessibility`).
  Keep a page's repeated locators as small named functions in the test file
  (`const searchBox = (page) => page.getByRole('searchbox', { name: 'Search' })`), not page objects.
- **Waits:** always Playwright's web-first assertions (`await expect(locator).toBeVisible()`,
  `toHaveText`, `toHaveValue`, `toHaveCount(0)`), which retry, or `expect.poll` for table reads and
  database state.
  Never sleep, and don't assert loading states, because they aren't reliable.
- **Style:** one test per behavior, named after what the user sees or does ("imports a key and shows
  it once"). No assertion messages.

```ts
// tests/edition.ui.test.ts
import { createEdition } from "../db.ts";
import { expect, test } from "../fixtures.ts";

test("shows the stories of the day grouped by section", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Birmensdorf", headline: "Village choir fills the church" },
      { section: "Hungary", headline: "Budapest opens a rooftop garden" },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const birmensdorf = page.getByRole("region", { name: "Birmensdorf" });
  await expect(birmensdorf.getByRole("heading", { name: "Village choir fills the church" })).toBeVisible();
});
```

```ts
// playwright.config.ts (essentials)
export default defineConfig({
  testDir: "tests",
  testMatch: "*.ui.test.ts",
  workers: 1,
  retries: process.env.CI ? 2 : 0,
  forbidOnly: Boolean(process.env.CI),
  use: { baseURL: pod.baseUrl, trace: "retain-on-failure", screenshot: "only-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
```

```ts
// fixtures.ts
export const test = base.extend<{ resetState: void }>({
  resetState: [async ({}, use) => { await resetState(); await use(); }, { auto: true }],
  context: async ({ context }, use) => { await signIn(context); await use(context); },
});
```

### API tests

`api` tests are plain Vitest tests in Node (`vitest.config.ts` with `environment: "node"`,
`fileParallelism: false` and `setupFiles: ["./api-setup.ts"]`). They call
`${pod.baseUrl}/api` with `fetch`. Expect only a handful per feature. Write one only when no
UI can show the behavior:

- **The server's own security checks.** `ui` tests stand in for the gateway with a valid token, so
  rejections of a missing, malformed, tampered or wrongly signed token, a missing role, or a
  cross-site request (sent with `Sec-Fetch-Site: cross-site`) can only be
  tested here.
- **What a response must not contain**, such as the model's raw answer in an edition.
- **HTTP details the UI hides**, such as caching headers.
- **Requests no UI can send**, such as triggering the daily generation the scheduler starts.

Ordering, search, filters, validation messages, empty states and everything else a user sees are
`ui` tests. When a later step adds the UI for a behavior first tested through the API, move the test
to the UI in that step.

## Unit tests (complex utilities only)

Write a unit test only for a complex utility: a pure function with enough logic that testing it
through the pod would need many slow cases or couldn't pin down its edges. Examples are parsing and
validating the model's structured answer, de-duplicating stories against earlier editions, and
working out which date an edition is for in the configured time zone.

- Client: Vitest, a `*.test.ts` file next to the module. Code that needs DOM APIs
  runs in the `jsdom` environment. The `test` script is
  `vitest run`.
- Server: a `#[cfg(test)] mod tests` next to the code, with plain `#[test]`. `cargo test` needs no
  database or other running service.
- Use table-driven cases for edge inputs. Write test data by hand in the shape of the real data,
  in the test file or in `fixtures/` next to it. Don't commit content copied from a third party,
  such as news articles.
- Don't unit test components, hooks, handlers, store functions, thin wrappers, constants or code that
  only wires things together. The e2e suite covers those.
- Don't test the server's router in process (`tower::ServiceExt::oneshot`, `Router::into_service`)
  even though the installed `axum`, `rust-axum` and `rust-testing` skills suggest it. Routing,
  middleware, extractors and error mapping are tested e2e against the pod, where the real image,
  gateway stand-in and database run.

## Static analysis (the base)

Static checks are the cheapest tests, so lean on them. Make invalid states unrepresentable with
discriminated unions and Rust enums. Use `strict` TypeScript and ESLint, `cargo clippy -D warnings`,
and Diesel queries type-checked against `schema.rs`. Don't write a runtime test for something the
type checker already rules out.

## Review checklist

- [ ] Every new feature and spec scenario has an e2e test through the pod, and no other test
      duplicates it.
- [ ] `api` tests cover only what no UI can reach. Nothing an `api` test checks is visible in the
      SPA.
- [ ] Unit tests exist only for complex utilities. There are no component tests and no tests
      against a mounted server.
- [ ] Each test arranges its own data after the reset and doesn't rely on another test.
- [ ] Nothing we own is mocked. External systems are mock containers with `/reset`, and there is no
      MSW.
- [ ] Locators are role-based with accessible names (`playwright-core` locator strategy). No test
      IDs, CSS or XPath; missing roles or names were fixed in the markup (`accessibility`).
- [ ] DOM assertions use Playwright's web-first `await expect(locator)...`, and any table is compared
      with `expect.poll(() => tableData(...)).toEqual(...)`.
- [ ] No sleeps, no loading-state assertions, no assertion messages and no snapshot tests (unless
      the output is a serialization).
- [ ] SQL and tokens live in the Node helpers (`db.ts`, `auth.ts`), never in the app's page.
