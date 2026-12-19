import { defineConfig } from "vitest/config";

const ci = Boolean(process.env.CI);

// `api` tests only; `ui` tests run in Playwright Test (playwright.config.ts).
export default defineConfig({
  test: {
    include: ["tests/**/*.api.test.ts"],
    environment: "node",
    setupFiles: ["./api-setup.ts"],
    // One pod, one database: files run one at a time, and each test resets state.
    fileParallelism: false,
    retry: ci ? 2 : 0,
    allowOnly: !ci,
  },
});
