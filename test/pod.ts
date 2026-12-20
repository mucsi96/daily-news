// Node only: where the test pod is. scripts/pod_up.sh writes its addresses to
// test/.pod.env, and every helper builds its URLs from here.
import { existsSync, readFileSync } from "node:fs";
import { parseEnv } from "node:util";

const file = new URL(".pod.env", import.meta.url);

if (!existsSync(file)) {
  throw new Error("Start the test pod with scripts/pod_up.sh");
}

const env = parseEnv(readFileSync(file, "utf8"));

function value(key: string): string {
  const found = env[key];
  if (!found) {
    throw new Error(`test/.pod.env has no ${key}. Start the test pod with scripts/pod_up.sh`);
  }
  return found;
}

export const pod = {
  name: value("POD_NAME"),
  /** The app behind Traefik, the only entry point. */
  baseUrl: value("BASE_URL"),
  dbPort: Number(value("DB_PORT")),
  oidcUrl: value("OIDC_URL"),
  openaiUrl: value("OPENAI_URL"),
};
