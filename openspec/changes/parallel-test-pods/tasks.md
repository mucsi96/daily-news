# Tasks

## 1. The suite finds its pod

- [x] 1.1 Make `scripts/pod_up.sh` write `test/.pod.env` (`POD_NAME`, `BASE_URL`, `DB_PORT`, `OIDC_URL`, `OPENAI_URL`), still with today's name and ports, and add it to `.gitignore`. Add `test/pod.ts` that reads it, exports `pod.name`, `pod.baseUrl`, `pod.dbPort`, `pod.oidcUrl` and `pod.openaiUrl`, and throws "Start the test pod with scripts/pod_up.sh" when the file is missing. Use it in `playwright.config.ts`, `db.ts`, `auth.ts`, `openai.ts` and the `*.api.test.ts` files. Make `scripts/pod_down.sh` and the CI pod-log step in `.github/workflows/pipeline.yml` take the pod name from the file, and make `pod_down.sh` delete it. Replace the fixed ports in the `testing` and `server-stack` skills with the address file. Verify: `grep -rnE "815[0-9]|daily-news-test\b" test --include='*.ts' --exclude-dir=node_modules` finds only the OIDC client's registered `redirect_uri` and client id in `auth.ts`; `npm test` passes; running `npm test` after `scripts/pod_down.sh` fails with the hint; CI is green.
- [ ] 1.2 Make `scripts/pod_up.sh` render `test/.pod.yaml` (gitignored) with `POD_NAME=daily-news-test-<checkout>` and play it with `--publish 127.0.0.1::<containerPort>` for 80, 5432, 8153 and 8154 (no `hostPort` left in `test/test-pod.yaml`, and the mock OIDC comment says the issuer comes from `mock-oidc.json`). It reads the ports with `podman port` into `test/.pod.env` and prints the app URL. Make `scripts/pod_down.sh` run `kube down` on `test/.pod.yaml`. Update the `testing` skill's pod and "Ports" descriptions. Verify: while another pod holds 8150–8154, two worktrees each run `scripts/pod_up.sh` and `npm test` at the same time and both pass, the signed-in tests included; `scripts/pod_down.sh` in one leaves the other's pod running; CI is green. Note the one-time `podman pod rm -f daily-news-test` in the PR.

## 2. Each pod runs its own build

- [ ] 2.1 Make `scripts/pod_up.sh` build the server and mock OpenAI images with `--iidfile` and substitute the image IDs into `test/.pod.yaml`. Keep the `:test` tags when `SKIP_BUILD=1`. Verify: after `scripts/pod_up.sh` in worktree A, rebuild the server image in worktree B, then check that `podman inspect --format '{{.Image}}'` on A's server container still matches A's iidfile and A's `npm test` passes; CI (`SKIP_BUILD=1`) is green.

## Workflow follow-up

- Archive the change after its last step is merged.
- If the `delivery` skill (mucsi96/delivery-skill) has not yet taken film-tracker's pattern, lift it there:
  - `templates/pod_up.sh` and `templates/pod_down.sh`: pod name per checkout, Podman-chosen ports bound to `127.0.0.1` for every published port, image IDs, `test/.pod.env`.
  - `templates/pipeline.yml`: the pod-log step reads the pod name from the file.
  - SKILL.md: change "Traefik, the only entry point, on host port 8150".

  Then run `npx skills update -p` here.
