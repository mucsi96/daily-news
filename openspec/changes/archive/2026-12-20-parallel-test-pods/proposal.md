# Proposal

## Why

The test pod publishes fixed host ports (8150, 8152–8154) under a fixed pod name, `daily-news-test`. So it
cannot start while another app's test pod holds those ports (`film-tracker-test` holds 8150 and 8152–8155),
and two checkouts of daily-news (worktrees) cannot run their e2e suites side by side. Worse, a second
`scripts/pod_up.sh` tears down the first checkout's pod. Parallel worktrees are now the normal way of working,
so the suite has to stop assuming it owns the machine.

## What Changes

- Podman picks a free host port for each of the four published ports (Traefik, PostgreSQL, mock OIDC,
  mock OpenAI), bound only to `127.0.0.1`. Each container keeps its fixed in-pod port.
- Each checkout gets its own pod name, so pods from different checkouts never replace each other.
- Each pod runs the images its own `pod_up.sh` built, not whatever a parallel build last tagged
  `localhost/daily-news-*:test`.
- `scripts/pod_up.sh` writes the pod's addresses to `test/.pod.env` (gitignored): the pod name, the app's
  base URL, the PostgreSQL port and each mock's URL. The test suite, `scripts/pod_down.sh` and the CI log
  step read it instead of hard-coded ports and names.
- The `testing` and `server-stack` skills stop naming fixed ports and describe the address file.

## Capabilities

### New Capabilities

None. The change sets `skip_specs: true` because only the test harness changes.

### Modified Capabilities

None.

## Impact

- `test/test-pod.yaml`, `scripts/pod_up.sh`, `scripts/pod_down.sh`, `.gitignore`.
- A new `test/pod.ts`, and the test helpers that hard-code an address: `playwright.config.ts`, `db.ts`,
  `auth.ts`, `openai.ts` and the `*.api.test.ts` files.
- `.github/workflows/pipeline.yml`: the pod-log step reads the pod name from `test/.pod.env`.
- `.agents/skills/testing/SKILL.md` and `.agents/skills/server-stack/SKILL.md` (committed project skills).
- It departs from the installed `delivery` skill, which says "Traefik … on host port 8150". The skill's
  `pod_up.sh` template and text are updated in its own repository after this change lands (see tasks,
  "Workflow follow-up"). film-tracker made the same change, so both apps end up on one pattern.
- No app or server code changes. No new dependencies: Podman chooses the ports, and Node's built-in
  `util.parseEnv` reads the file.
