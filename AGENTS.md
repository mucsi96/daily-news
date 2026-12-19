# Daily News - Contributor guidance

## Code Review Rules

- Review the PR diff for actionable correctness, security, data-loss, and deployment regressions; cite the changed file/line and concrete impact.
- Preserve authentication boundaries, persisted data compatibility, and the project's documented build/test/deploy contracts. Adapt shared patterns to this project's stack.
- Report missing behavioral coverage where it would catch a specific regression; leave formatting and mechanical checks to CI.

## Spec-driven development

This repo uses [OpenSpec](https://github.com/Fission-AI/OpenSpec) with OpenCode as the tool.
Specs live in `openspec/specs/` and proposals in `openspec/changes/`. Start a change with
`openspec-propose`, implement it with `openspec-apply-change`, and finish with `openspec-archive-change`.

Plans are reviewed in GitHub. Creating a change branches `openspec/<change-name>/plan` from an up-to-date
`main`. When the planning artifacts are complete and validate, the agent opens a pull request titled
`<change-name> - plan` and stops. Implementation starts only after that pull request is merged.

Implementation goes in small steps, ideally one checkbox (`- [ ] N.M` in `tasks.md`) per session and per
pull request, so each review is small. When a checkbox cannot be merged on its own, the step also takes the
next checkboxes of the same `## N.` group, only as many as it needs to be mergeable. Apply checks that no PR
for the change is still open, branches from an up-to-date `main`, implements only the next step, opens a PR
and stops. After the PR is merged, start a new session for the next step.
Both are set in `openspec/config.yaml` (`rules.tasks`, `operations.apply` and the `lifecycle` actions), not
in the skill files, so `openspec update` does not overwrite them.
The OpenSpec workflow skills are committed in `.agents/skills/openspec*`. To refresh them after an
OpenSpec upgrade, run `npx @fission-ai/openspec@latest update` and commit the result.

## Agent skills

Third-party skills are installed for OpenCode with the [`skills`](https://github.com/vercel-labs/skills)
CLI. They go into `.agents/skills/`, are pinned in `skills-lock.json`, and are not committed.
`skills.config.yaml` sets OpenCode as the default agent and makes the CLI keep each skill's
`.gitignore` entry (between `# skills:start` and `# skills:end`). After cloning, restore them with:

```bash
npx skills install
```

Add a skill with `npx skills add <owner/repo> --skill <name> -p -y`, and update them with
`npx skills update -p`. Don't edit installed skills or their `.gitignore` block by hand. When an
installed skill gives advice that doesn't fit this project, the committed project skill for that
area wins and names the advice it overrides (for example, `server-stack` for `rust-diesel` and
`axum`).

The project's own skills are committed:

- `.agents/skills/architecture` holds the house engineering principles: KISS, no over-engineering or
  premature design or optimization, DRY, deep modules, modular design, strategic programming, TDD,
  functional style and the Boy Scout Rule. It also says which wins when the installed skills
  disagree. Follow it for every change.
- `.agents/skills/server-stack` holds the project's rules for `server/`: Axum 0.8 on Tokio, Hyper and
  Tower, Diesel (through `diesel-async`) on PostgreSQL and Serde. Axum is chosen for its tight integration with Tokio, Hyper
  and Tower, so cross-cutting concerns such as token validation (`axum-jwt-auth`) and CSRF
  (`tower-sec-fetch`) come from maintained crates instead of in-house code. The installed `axum` and
  `rust-axum` skills cover the framework itself. It also sets the rules for the OpenAI client and
  the scheduled daily generation. Follow it for every change in `server/`.
- `.agents/skills/testing` is the testing strategy, based on the Testing Trophy. Behavior is tested e2e against the Podman test pod (`podman kube play`)
  with a mock OpenAI container: UI tests in Playwright Test with semantic (role-based) locators, and a few API tests in Vitest for what no UI can reach, with state reset before every test. The only other tests are unit tests for complex utilities, client and server alike.
  Follow it for every test.

Follow the `delivery` skill for any change to `.github/`, `scripts/`, Dockerfiles or deployment.
When filling in its templates, use these Daily News values:

- App name (replaces the `my-app` placeholder): `daily-news`
- Owner (replaces `OWNER`): `mucsi96`
- App hostname: `news.<dns zone>` (registered in `p07`)
- The optional `extension/` component is not in scope.

| Area | Skills | Source |
| --- | --- | --- |
| Rust | `rust-best-practices` | apollographql/skills |
| Rust server stack | `server-stack` (project rules for Axum 0.8 + Tower + Diesel on PostgreSQL + Serde, committed) | this repo |
| Axum | `axum` (Axum 0.8 API: routing, extractors, middleware, tower-http, 0.7 → 0.8 migration) | melonask/axum-skills |
| Rust backend / Tokio | `rust-tokio`, `rust-axum`, `rust-errors`, `rust-reliability`, `rust-observability`, `rust-security`, `rust-testing` | dankosik/rust-backend-skills |
| Rust database | `rust-diesel` (schema, models, queries, transactions, migrations; the server runs them through `diesel-async`, see `server-stack`) | uswuth/rustoria |
| Rust JSON | `rust-serde` (Serde at the wire boundary, `try_from` validation) | rewrite-rs/skills |
| React | `vercel-react-best-practices`, `vercel-composition-patterns` | vercel-labs/agent-skills |
| Server state | `react-query` (TkDodo's guides) | umxr/react-query-skills |
| UI / design | `shadcn` | shadcn/ui (official) |
| UI / design | `frontend-design` | anthropics/skills |
| UI / design | `web-design-guidelines` | vercel-labs/agent-skills |
| UI / design | `accessibility` (WCAG 2.2, semantic markup that role-based tests can find) | addyosmani/web-quality-skills |
| Testing | `testing` (Testing Trophy: e2e against the Podman test pod, unit tests only for complex utilities, committed) | this repo |
| Testing | `playwright-best-practices` (Playwright Test: locators, assertions, fixtures, extensions, CI) | currents-dev/playwright-best-practices-skill |
| Testing | `playwright-core` (its `locator-strategy.md` is the reference for semantic locators) | testdino-hq/playwright-skill |
| Testing | `playwright-trace` (reading Playwright traces from the CLI, official) | microsoft/playwright |
| Testing | `vitest` (Vitest runner, config, mocking; generated from the Vitest docs) | antfu/skills |
| Testing | `tdd` (red-green-refactor) | mattpocock/skills |
| Architecture | `software-design-philosophy` (deep modules, strategic programming), `clean-code` | wondelai/skills |
| Architecture | `codebase-design` (deep-module vocabulary, used by `tdd`) | mattpocock/skills |
| Architecture | `architecture` (house principles, committed) | this repo |
| Delivery | `delivery` (CI, hosting, versioning, deployment, templates) | mucsi96/delivery-skill |

## Design

`DESIGN.md` is the design source of truth: a classic broadsheet newspaper on screen and a
black-and-white newspaper page in print. `design/shadcn-theme.css` maps shadcn/ui's theme variables
onto its newsprint palette. Use it as the app's Tailwind theme.

## Codex automation

Use native Codex GitHub reviews and `@codex` PR tasks with ChatGPT sign-in.
