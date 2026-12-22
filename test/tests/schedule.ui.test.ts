import { zurichDay } from "../dates.ts";
import { createEdition } from "../db.ts";
import { expect, test } from "../fixtures.ts";
import { restartServer } from "../pod.ts";

test("Interrupted edition", async ({ page }) => {
  await createEdition({ date: zurichDay(), status: "generating" });

  await restartServer();
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "A mai számot nem sikerült kinyomtatni." })).toBeVisible();
  await expect(page.getByRole("button", { name: "Újrapróbálás" })).toBeVisible();
});
