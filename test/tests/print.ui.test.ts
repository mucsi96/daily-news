import type { Page } from "@playwright/test";
import { PDFParse } from "pdf-parse";
import { createEdition, type StoryFixture } from "../db.ts";
import { expect, test } from "../fixtures.ts";

const region = (page: Page, name: string) => page.getByRole("region", { name });
const story = (page: Page, headline: string | RegExp) => page.getByRole("article", { name: headline });

const white = "rgb(255, 255, 255)";
const black = "rgb(0, 0, 0)";

const choir: StoryFixture = {
  section: "Birmensdorf",
  headline: "Village choir fills the church",
  deck: "Two hundred singers joined the Advent concert",
  paragraphs: ["The church was full on Sunday evening.", "The choir sang for an hour."],
  sources: [
    {
      publication: "Limmattaler Zeitung",
      title: "Advent concert in Birmensdorf",
      url: "https://www.limmattalerzeitung.ch/birmensdorf-advent",
    },
  ],
};

const apollo: StoryFixture = { section: "On this day", headline: "Apollo 8 orbits the Moon", year: 1968 };

/** Three editions in a row, so the middle one links to both neighbours. */
async function createThreeEditions() {
  await createEdition({ date: "2026-12-19" });
  await createEdition({ date: "2026-12-20", stories: [choir, apollo] });
  await createEdition({ date: "2026-12-21" });
}

test("Print button", async ({ page }) => {
  // The real dialog would block the page, so count the calls instead.
  await page.addInitScript(() => {
    const counted = window as Window & { printCalls?: number };
    counted.printCalls = 0;
    window.print = () => {
      counted.printCalls! += 1;
    };
  });
  await createEdition({ date: "2026-12-20", stories: [choir] });

  await page.goto("/editions/2026-12-20");
  await page.getByRole("button", { name: "Print" }).click();

  await expect
    .poll(() => page.evaluate(() => (window as Window & { printCalls?: number }).printCalls))
    .toBe(1);
});

test("Controls hidden in print", async ({ page }) => {
  await createThreeEditions();

  await page.goto("/editions/2026-12-20");
  await expect(page.getByRole("button", { name: "Print" })).toBeVisible();
  await page.emulateMedia({ media: "print" });

  await expect(page.getByRole("heading", { level: 1, name: "Daily News" })).toBeVisible();
  await expect(story(page, choir.headline)).toBeVisible();
  await expect(story(page, choir.headline).getByRole("link", { name: "Limmattaler Zeitung" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Print" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Previous edition" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Next edition" })).toBeHidden();
});

test("Today's notice hidden in print", async ({ page }) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  await createEdition({ date: "2026-01-01", stories: [choir] });
  await createEdition({ date: today, status: "failed" });

  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("Today's edition could not be printed.");
  await page.emulateMedia({ media: "print" });

  await expect(page.getByRole("status")).toBeHidden();
  await expect(story(page, choir.headline)).toBeVisible();
});

test("Printed colors", async ({ page }) => {
  await createThreeEditions();

  await page.goto("/editions/2026-12-20");
  await page.emulateMedia({ media: "print" });

  await expect.poll(() => page.evaluate(() => getComputedStyle(document.body).backgroundColor)).toBe(white);
  await expect(page.getByRole("heading", { level: 1, name: "Daily News" })).toHaveCSS("color", black);
  const birmensdorf = region(page, "Birmensdorf");
  await expect(birmensdorf.getByRole("heading", { name: "Birmensdorf" })).toHaveCSS("color", black);
  await expect(birmensdorf.getByRole("heading", { name: "Birmensdorf" })).toHaveCSS("border-bottom-color", black);
  await expect(story(page, choir.headline).getByRole("heading")).toHaveCSS("color", black);
  await expect(story(page, choir.headline).getByText(choir.paragraphs![0])).toHaveCSS("color", black);
  await expect(story(page, choir.headline).getByText("Sources", { exact: true })).toHaveCSS("color", black);
  await expect(story(page, choir.headline).getByRole("link", { name: "Limmattaler Zeitung" })).toHaveCSS(
    "color",
    black,
  );
  const onThisDay = region(page, "On this day");
  await expect(onThisDay).toHaveCSS("background-color", /rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\)/);
  await expect(onThisDay).toHaveCSS("border-top-color", black);
});

test("Sources print as names", async ({ page }) => {
  await createEdition({ date: "2026-12-20", stories: [choir] });

  await page.goto("/editions/2026-12-20");
  await expect(story(page, choir.headline)).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true });

  const { text } = await new PDFParse({ data: pdf }).getText();
  expect(text).toContain("Limmattaler Zeitung");
  expect(text).not.toContain("limmattalerzeitung.ch");
});
