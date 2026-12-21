// Node only: where the test pod is. scripts/pod_up.sh writes its addresses to
// test/.pod.env, and every helper builds its URLs from here.
import { execFile } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { parseEnv, promisify } from "node:util";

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

const execFileAsync = promisify(execFile);

/** Restarts the server container, as a crash or a deploy would, and waits until it is healthy again. */
export async function restartServer(): Promise<void> {
  const container = `${pod.name}-server`;
  await execFileAsync("podman", ["restart", container]);
  const deadline = Date.now() + 60_000;
  for (;;) {
    try {
      await execFileAsync("podman", ["healthcheck", "run", container]);
      return;
    } catch (error) {
      if (Date.now() > deadline) throw error;
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}
