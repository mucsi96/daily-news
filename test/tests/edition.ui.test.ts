import type { Page } from "@playwright/test";
import { zurichDay } from "../dates.ts";
import { createEdition } from "../db.ts";
import { expect, test } from "../fixtures.ts";

const region = (page: Page, name: string) => page.getByRole("region", { name });
const story = (page: Page, headline: string | RegExp) => page.getByRole("article", { name: headline });

test("Latest edition on the front page", async ({ page }) => {
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21" });

  await page.goto("/");

  await expect(page.getByText("Monday, 21 December 2026", { exact: true })).toBeVisible();
});

test("Folio line", async ({ page }) => {
  await createEdition({ date: "2026-12-19" });
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21" });

  await page.goto("/editions/2026-12-21");

  await expect(page.getByRole("heading", { level: 1, name: "Daily News" })).toBeVisible();
  await expect(page.getByText("Monday, 21 December 2026", { exact: true })).toBeVisible();
  await expect(page.getByText("No. 3", { exact: true })).toBeVisible();
});

test("Section order", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Hungary", headline: "Budapest opens a rooftop garden" },
      { section: "Birmensdorf", headline: "Village choir fills the church" },
      { section: "Europe", headline: "Night trains return to the Alps" },
      { section: "World", headline: "Coral reef grows back faster than expected" },
      { section: "On this day", headline: "Apollo 8 orbits the Moon", year: 1968 },
      { section: "On this day", headline: "The first crossword is printed", year: 1913 },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const regions = page.getByRole("region");
  await expect(regions).toHaveCount(5);
  for (const [index, name] of ["Birmensdorf", "Europe", "World", "Hungary", "On this day"].entries()) {
    await expect(regions.nth(index)).toHaveAccessibleName(name);
  }
  await expect(region(page, "Hungary").getByRole("heading", { level: 3 })).toHaveText([
    "Budapest opens a rooftop garden",
  ]);
});

test("Empty section is omitted", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Hungary", headline: "Budapest opens a rooftop garden" },
      { section: "Europe", headline: "Night trains return to the Alps" },
    ],
  });

  await page.goto("/editions/2026-12-21");

  await expect(region(page, "Hungary")).toBeVisible();
  await expect(region(page, "Ukraine")).toHaveCount(0);
});

test("Lead story", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Birmensdorf", headline: "Village choir fills the church" },
      { section: "Zurich", headline: "Lake swimmers greet the winter sun" },
      {
        section: "Zurich",
        headline: "Tram drivers knit scarves for the zoo",
        deck: "Forty scarves keep the penguins' keepers warm",
        lead: true,
      },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const lead = page.getByRole("article").first();
  await expect(lead).toHaveAccessibleName("Tram drivers knit scarves for the zoo");
  await expect(lead.getByText("Forty scarves keep the penguins' keepers warm")).toBeVisible();
  await expect(region(page, "Zurich").getByRole("article")).toHaveCount(1);
  await expect(region(page, "Zurich").getByRole("article")).toHaveAccessibleName(
    "Lake swimmers greet the winter sun",
  );
});

test("Story with two sources", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      {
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
          {
            publication: "Gemeinde Birmensdorf",
            title: "Adventskonzert",
            url: "https://www.birmensdorf.ch/adventskonzert",
          },
        ],
      },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const choir = story(page, "Village choir fills the church");
  await expect(choir.getByRole("heading", { name: "Village choir fills the church" })).toBeVisible();
  await expect(choir.getByText("Two hundred singers joined the Advent concert")).toBeVisible();
  await expect(choir.getByText("The church was full on Sunday evening.")).toBeVisible();
  await expect(choir.getByText("The choir sang for an hour.")).toBeVisible();
  await expect(choir.getByRole("link", { name: "Limmattaler Zeitung" })).toHaveAttribute(
    "href",
    "https://www.limmattalerzeitung.ch/birmensdorf-advent",
  );
  await expect(choir.getByRole("link", { name: "Gemeinde Birmensdorf" })).toHaveAttribute(
    "href",
    "https://www.birmensdorf.ch/adventskonzert",
  );
});

test("Inline citation is a link", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      {
        section: "Birmensdorf",
        headline: "Gymnast leads the village club",
        paragraphs: ["She competed. ([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))"],
      },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const gymnast = story(page, "Gymnast leads the village club");
  await expect(gymnast.getByRole("paragraph").filter({ hasText: "She competed." })).toHaveText(
    "She competed. (birmensdorfer.ch)",
  );
  await expect(gymnast.getByRole("link", { name: "birmensdorfer.ch" })).toHaveAttribute(
    "href",
    "https://birmensdorfer.ch/getroffen/",
  );
});

test("On this day story shows its year", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [{ section: "On this day", headline: "Apollo 8 orbits the Moon", year: 1968 }],
  });

  await page.goto("/editions/2026-12-21");

  const apollo = region(page, "On this day").getByRole("article", { name: /Apollo 8 orbits the Moon/ });
  await expect(apollo.getByRole("heading")).toHaveText("1968 Apollo 8 orbits the Moon");
});

test("Open an earlier edition", async ({ page }) => {
  await createEdition({ date: "2026-12-19" });
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21" });

  await page.goto("/editions/2026-12-20");
  await page.getByRole("link", { name: "Previous edition" }).click();

  await expect(page).toHaveURL("/editions/2026-12-19");
  await expect(page.getByText("Saturday, 19 December 2026", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Next edition" })).toHaveAttribute("href", "/editions/2026-12-20");
  await expect(page.getByRole("link", { name: "Previous edition" })).toHaveCount(0);
});

test("No edition on that date", async ({ page }) => {
  await createEdition({ date: "2026-12-20" });

  await page.goto("/editions/2026-01-01");

  await expect(page.getByRole("heading", { name: "There is no edition for 1 January 2026." })).toBeVisible();
  await page.getByRole("link", { name: "Read the latest edition" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("Sunday, 20 December 2026", { exact: true })).toBeVisible();
});

test("No edition yet", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "No edition has been printed yet." })).toBeVisible();
});

test("Edition being made is not shown", async ({ page }) => {
  await createEdition({ date: zurichDay(-1), stories: [{ section: "Zurich", headline: "Yesterday's good news" }] });
  await createEdition({ date: zurichDay(), status: "generating" });

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("Today's edition is still at the printer.");
  await expect(story(page, "Yesterday's good news")).toBeVisible();
});

test("Today's edition failed", async ({ page }) => {
  await createEdition({ date: zurichDay(-1), stories: [{ section: "Zurich", headline: "Yesterday's good news" }] });
  await createEdition({ date: zurichDay(), status: "failed" });

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("Today's edition could not be printed.");
  await expect(story(page, "Yesterday's good news")).toBeVisible();
});

test("Today's edition is being made and nothing is published yet", async ({ page }) => {
  await createEdition({ date: zurichDay(), status: "generating" });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Today's edition is still at the printer." })).toBeVisible();
});
