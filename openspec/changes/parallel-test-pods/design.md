# Design

## Context

`test/test-pod.yaml` publishes Traefik on 8150, PostgreSQL on 8152, mock OIDC on 8153 and mock OpenAI on
8154. These ports and the pod name `daily-news-test` are hard-coded in the test helpers (`playwright.config.ts`,
`db.ts`, `auth.ts`, `openai.ts`, both `*.api.test.ts` files), in `scripts/pod_up.sh`/`pod_down.sh` and in the
CI pod-log step. There is no module that owns the pod's addresses. `pod_up.sh` starts the pod and exits, and
the suite runs later, possibly many times. CI runs the same script with `SKIP_BUILD=1` against images loaded
from tarballs tagged `localhost/daily-news-*:test`.

The server requires the token issuer to be exactly `OIDC_ISSUER` (`http://localhost:8153/default`) and reaches
the mock inside the pod, on the container port. The mock's issuer comes from `issuer_url` in
`test/mock-oidc.json`, not from the request: checked against `mock-oidc-provider:15` with this repo's config
on a Podman-chosen port, a token fetched with plain `fetch` from `http://localhost:<port>` carried
`iss: http://localhost:8153/default`. So, unlike film-tracker, the test helpers need no `Host` header trick.

## Goals / Non-Goals

**Goals:**
- Any number of daily-news checkouts, and other apps' test pods, run their pods and suites at the same time.
- The suite finds its pod without anyone choosing or configuring a port.
- CI keeps running exactly `scripts/pod_up.sh` followed by `npm test`.

**Non-Goals:**
- Readable per-checkout hostnames such as `name.localhost`.
- Changing how the pod is laid out. Every container, its in-pod port and Traefik's routes stay as they are.
- Running several suites against one pod. Each pod still serves one suite with one worker.

## Decisions

### Podman picks every host port

The yaml keeps `containerPort` and drops every `hostPort`. `pod_up.sh` runs `podman kube play` with one
`--publish 127.0.0.1::<containerPort>` each for 80 (Traefik), 5432, 8153 and 8154. Podman binds a free port at
once, and `podman port <pod>-<container> <containerPort>` reads it back. All four published ports are handled
the same way.

Alternatives considered (as in film-tracker, where they were tried or reviewed):
- **portless.** Routes HTTP only, so PostgreSQL is not covered, and it needs a long-running wrapper around a
  script that exits.
- **Our own allocator (bind port 0, release it, pass the number to Podman).** There's a gap between the
  release and Podman's bind, and two checkouts starting together is exactly when another process takes the
  port.
- **Routing the mocks through Traefik under `/_mock/<name>`.** Fewer published ports, but test-only routes in
  the gateway mirror and the mocks handled differently from PostgreSQL.
- **Fixed port offset per checkout.** Needs someone to hand out offsets, and still clashes with other apps.

Binding `127.0.0.1` instead of `0.0.0.0` also stops the test database and the mocks being reachable from the
network.

### The OIDC issuer stays fixed by the mock's config

`auth.ts` talks to the mock at `pod.oidcUrl` with `fetch`, as now. The tokens keep the issuer from
`mock-oidc.json`, which the server's `OIDC_ISSUER` matches. The client's `redirect_uri`
(`http://localhost:8150/test`) is only a registered string the mock compares; the helper never follows the
redirect, so it stays as it is. The yaml comment claiming the container port must equal the host port is
corrected to say the issuer comes from `mock-oidc.json`.

### `test/.pod.env` is the hand-off, and `test/pod.ts` owns it

`pod_up.sh` writes plain `KEY=value` lines: `POD_NAME`, `BASE_URL=http://localhost:<port>`, `DB_PORT`,
`OIDC_URL` and `OPENAI_URL`. That form works for bash's `.` (used by `pod_down.sh` and CI) and for Node's
`util.parseEnv`.

A new `test/pod.ts` is the one module that knows where the pod is: it reads the file once and exports
`pod.name`, `pod.baseUrl`, `pod.dbPort`, `pod.oidcUrl` and `pod.openaiUrl`. When the file is missing, it
throws "Start the test pod with scripts/pod_up.sh". Every other helper builds its URLs from these: the API at
`${pod.baseUrl}/api`, the OIDC provider and the OpenAI mock's control endpoints. `playwright.config.ts` takes
its `baseURL` from it too. Env vars were rejected: they die with the `pod_up.sh` process, so they would force
every test command to run inside it.

`pod_down.sh` removes the file, so a stale address fails with the hint rather than a refused connection.

### One pod name per checkout

`POD_NAME=daily-news-test-<checkout>`, where `<checkout>` is the checkout directory's basename, lowercased
and reduced to `[a-z0-9-]`. The name is readable in `podman pod ps` and stable across runs, so `pod_up.sh`
still replaces its own previous pod.

`pod_up.sh` writes `test/.pod.yaml` (gitignored) from `test/test-pod.yaml`, with the name substituted.
`pod_down.sh` runs `podman kube down test/.pod.yaml`. The `hostPath` volumes stay relative to the checkout,
so `client/dist` is already separate per checkout.

### Each pod runs the images its own build produced

Every checkout tags its builds `localhost/daily-news-*:test`. If checkout B finishes a build between A's
build and A's `kube play`, A's pod runs B's code. When `pod_up.sh` builds, it passes `--iidfile` to each
`podman build` (server and mock OpenAI) and substitutes the image IDs into `test/.pod.yaml`. With
`SKIP_BUILD=1` (CI, or a reuse on purpose), the `:test` tags stay. film-tracker confirmed that `kube play`
runs a container from a bare image ID.

## Risks / Trade-offs

- [The addresses change on every `pod_up.sh`, so a browser tab or bookmark on `:8150` goes stale]
  → `pod_up.sh` prints the app URL at the end, as it does now.
- [A later `mock-oidc-provider` release takes the issuer from the request's `Host`] → An `api` test that
  signs in fails at once. The fix then is film-tracker's: request tokens with `Host: localhost:8153` through
  `node:http`.
- [Two checkouts with the same directory basename get the same pod name and replace each other]
  → Rare with worktree directories named after branches or tasks. If it happens, rename a directory.
  A path hash would avoid it but make the name unreadable.
- [Pods from before this change keep their name `daily-news-test` and their ports]
  → One-time `podman pod rm -f daily-news-test`, noted in the PR of the step that renames the pod.
- [Builds referenced only by ID leave untagged images behind] → Podman already accumulates these.
  `podman image prune` clears them when no pod uses them.

## Migration Plan

Each task merges on its own with CI green: first the address file, then the chosen ports and pod name, then
the image IDs. Rolling back is a revert of the step. After the port-and-name step, a developer removes the
old `daily-news-test` pod once.
