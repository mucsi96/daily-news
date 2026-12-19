// `api` tests: every test starts from empty tables.
import { beforeEach } from "vitest";
import { resetState } from "./db.ts";

beforeEach(async () => {
  await resetState();
});
