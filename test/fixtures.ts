// The `test` every `ui` test imports: each test starts from empty tables, and
// signed in.
import { test as base } from "@playwright/test";
import { signIn } from "./auth.ts";
import { resetState } from "./db.ts";

export const test = base.extend<{ resetState: void }>({
  resetState: [
    async ({}, use) => {
      await resetState();
      await use();
    },
    { auto: true },
  ],
  context: async ({ context }, use) => {
    await signIn(context);
    await use(context);
  },
});

export { expect } from "@playwright/test";
