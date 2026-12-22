import type { Page } from "@playwright/test";
import { zurichDay } from "../dates.ts";
import { createEdition, createReader } from "../db.ts";
import { expect, test } from "../fixtures.ts";

const region = (page: Page, name: string) => page.getByRole("region", { name });
const source = (url: string) => ({ publication: "Example News", title: "A story", url });
const story = (page: Page, headline: string | RegExp) => page.getByRole("article", { name: headline });

test("Latest edition on the front page", async ({ page }) => {
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21" });

  await page.goto("/");

  await expect(page.getByText("2026. december 21., hétfő", { exact: true })).toBeVisible();
});

test("Another reader's edition is not shown", async ({ page }) => {
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21", reader: await createReader({ subject: "reader" }) });

  await page.goto("/");

  await expect(page.getByText("2026. december 20., vasárnap", { exact: true })).toBeVisible();
});

test("Folio line", async ({ page }) => {
  await createEdition({ date: "2026-12-19" });
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21" });

  await page.goto("/editions/2026-12-21");

  await expect(page.getByRole("heading", { level: 1, name: "Daily News" })).toBeVisible();
  await expect(page.getByText("2026. december 21., hétfő", { exact: true })).toBeVisible();
  await expect(page.getByText("3. szám", { exact: true })).toBeVisible();
});

test("Numbers count the reader's own editions", async ({ page }) => {
  const reader = await createReader({ subject: "reader" });
  for (const date of ["2026-12-16", "2026-12-17", "2026-12-18", "2026-12-19", "2026-12-20"]) {
    await createEdition({ date, reader });
  }
  await createEdition({ date: "2026-12-21" });

  await page.goto("/editions/2026-12-21");

  await expect(page.getByText("1. szám", { exact: true })).toBeVisible();
});

test("Owner keeps the earlier editions", async ({ page }) => {
  const beforeReaders = await createReader({ subject: null });
  for (const date of ["2026-12-19", "2026-12-20", "2026-12-21"]) {
    await createEdition({ date, reader: beforeReaders });
  }

  await page.goto("/");

  await expect(page.getByText("2026. december 21., hétfő", { exact: true })).toBeVisible();
  await expect(page.getByText("3. szám", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Előző szám" })).toBeVisible();
});

test("Section order", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Hungary", headline: "Budapest opens a rooftop garden" },
      { section: "Birmensdorf", headline: "Megtelt a templom a falusi kórus koncertjén" },
      { section: "Europe", headline: "Night trains return to the Alps" },
      { section: "World", headline: "Coral reef grows back faster than expected" },
      { section: "On this day", headline: "Apollo 8 orbits the Moon", year: 1968 },
      { section: "On this day", headline: "The first crossword is printed", year: 1913 },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const regions = page.getByRole("region");
  await expect(regions).toHaveCount(5);
  for (const [index, name] of ["Birmensdorf", "Európa", "Világ", "Magyarország", "Ezen a napon"].entries()) {
    await expect(regions.nth(index)).toHaveAccessibleName(name);
  }
  await expect(region(page, "Magyarország").getByRole("heading", { level: 3 })).toHaveText([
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

  await expect(region(page, "Magyarország")).toBeVisible();
  await expect(region(page, "Ukrajna")).toHaveCount(0);
});

test("Lead story", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Birmensdorf", headline: "Megtelt a templom a falusi kórus koncertjén" },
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
  await expect(region(page, "Zürich").getByRole("article")).toHaveCount(1);
  await expect(region(page, "Zürich").getByRole("article")).toHaveAccessibleName(
    "Lake swimmers greet the winter sun",
  );
});

test("Story with two sources", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      {
        section: "Birmensdorf",
        headline: "Megtelt a templom a falusi kórus koncertjén",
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

  const choir = story(page, "Megtelt a templom a falusi kórus koncertjén");
  await expect(choir.getByRole("heading", { name: "Megtelt a templom a falusi kórus koncertjén" })).toBeVisible();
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
        paragraphs: ["Versenyzett. ([birmensdorfer.ch](https://birmensdorfer.ch/getroffen/))"],
      },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const gymnast = story(page, "Gymnast leads the village club");
  await expect(gymnast.getByRole("paragraph").filter({ hasText: "Versenyzett." })).toHaveText(
    "Versenyzett. (birmensdorfer.ch)",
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

  const apollo = region(page, "Ezen a napon").getByRole("article", { name: /Apollo 8 orbits the Moon/ });
  await expect(apollo.getByRole("heading")).toHaveText("1968 Apollo 8 orbits the Moon");
});

test("Open an earlier edition", async ({ page }) => {
  await createEdition({ date: "2026-12-19" });
  await createEdition({ date: "2026-12-20" });
  await createEdition({ date: "2026-12-21" });

  await page.goto("/editions/2026-12-20");
  await page.getByRole("link", { name: "Előző szám" }).click();

  await expect(page).toHaveURL("/editions/2026-12-19");
  await expect(page.getByText("2026. december 19., szombat", { exact: true })).toBeVisible();
  await expect(page.getByRole("link", { name: "Következő szám" })).toHaveAttribute("href", "/editions/2026-12-20");
  await expect(page.getByRole("link", { name: "Előző szám" })).toHaveCount(0);
});

test("No edition on that date", async ({ page }) => {
  await createEdition({ date: "2026-12-20" });

  await page.goto("/editions/2026-01-01");

  await expect(page.getByRole("heading", { name: "Erre a napra nincs szám: 2026. január 1." })).toBeVisible();
  await page.getByRole("link", { name: "A legfrissebb szám" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByText("2026. december 20., vasárnap", { exact: true })).toBeVisible();
});

test("Another reader's date", async ({ page }) => {
  await createEdition({ date: "2026-12-20", reader: await createReader({ subject: "reader" }) });

  await page.goto("/editions/2026-12-20");

  await expect(page.getByRole("heading", { name: "Erre a napra nincs szám: 2026. december 20." })).toBeVisible();
});

test("No edition yet", async ({ page }) => {
  await page.goto("/");

  await expect(page.getByRole("heading", { name: "Még nem jelent meg szám." })).toBeVisible();
});

test("Edition being made is not shown", async ({ page }) => {
  await createEdition({ date: zurichDay(-1), stories: [{ section: "Zurich", headline: "Yesterday's good news" }] });
  await createEdition({ date: zurichDay(), status: "generating" });

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("A mai szám még a nyomdában van.");
  await expect(story(page, "Yesterday's good news")).toBeVisible();
});

test("Today's edition failed", async ({ page }) => {
  await createEdition({ date: zurichDay(-1), stories: [{ section: "Zurich", headline: "Yesterday's good news" }] });
  await createEdition({ date: zurichDay(), status: "failed" });

  await page.goto("/");

  await expect(page.getByRole("status")).toHaveText("A mai számot nem sikerült kinyomtatni.");
  await expect(story(page, "Yesterday's good news")).toBeVisible();
});

test("Today's edition is being made and nothing is published yet", async ({ page }) => {
  await createEdition({ date: zurichDay(), status: "generating" });

  await page.goto("/");

  await expect(page.getByRole("heading", { name: "A mai szám még a nyomdában van." })).toBeVisible();
});

test("Hungarian frame", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      { section: "Zurich", headline: "Napfényben úsztak a téli fürdőzők", sources: [source("https://zurich.example.ch/1")] },
      {
        section: "Europe",
        headline: "Visszatérnek az éjszakai vonatok az Alpokba",
        sources: [source("https://europe.example.com/2")],
      },
    ],
  });

  await page.goto("/editions/2026-12-21");

  await expect(page.locator("html")).toHaveAttribute("lang", "hu");
  await expect(page.getByRole("heading", { level: 1, name: "Daily News" })).toBeVisible();
  await expect(page.getByText("Csak jó hírek", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nyomtatás" })).toBeVisible();
  for (const article of await page.getByRole("article").all()) {
    await expect(article.getByText("Források", { exact: true })).toBeVisible();
  }
});

test("Earlier English edition", async ({ page }) => {
  await createEdition({
    date: "2026-12-21",
    stories: [
      {
        section: "Switzerland",
        headline: "Mountain village opens a free library",
        paragraphs: ["The library opened on Saturday."],
        sources: [source("https://swiss.example.ch/library")],
      },
    ],
  });

  await page.goto("/editions/2026-12-21");

  const library = region(page, "Svájc").getByRole("article", { name: "Mountain village opens a free library" });
  await expect(library.getByText("The library opened on Saturday.")).toBeVisible();
  await expect(library.getByText("Források", { exact: true })).toBeVisible();
  await expect(page.getByText("2026. december 21., hétfő", { exact: true })).toBeVisible();
  await expect(page.getByText("1. szám", { exact: true })).toBeVisible();
});
