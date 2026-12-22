import type { Page } from "@playwright/test";
import { zurichDay } from "../dates.ts";
import { createEdition } from "../db.ts";
import { expect, test } from "../fixtures.ts";
import { failSection, modelSource, modelStory, scriptSection } from "../openai.ts";

const onThisDay = (page: Page) => page.getByRole("region", { name: "Ezen a napon" });
const story = (page: Page, headline: string | RegExp) => page.getByRole("article", { name: headline });

/** The front page checks every 5 seconds while an edition is being made. */
const untilPrinted = { timeout: 15_000 };

const thisYear = Number(zurichDay().slice(0, 4));

/** Makes today's edition with one Zurich story, so it is published. */
async function printTodaysEdition(page: Page): Promise<void> {
  await scriptSection("Zurich", { stories: [modelStory("Lake swimmers greet the winter sun")] });
  await page.goto("/");
  await page.getByRole("button", { name: "Mai szám elkészítése" }).click();
  await expect(story(page, "Lake swimmers greet the winter sun")).toBeVisible(untilPrinted);
}

test("Stories shown with their year", async ({ page }) => {
  await scriptSection("On this day", {
    stories: [
      modelStory("Apollo 8 orbits the Moon", { year: 1968 }),
      modelStory("Radium is discovered", { year: 1898 }),
    ],
  });

  await printTodaysEdition(page);

  await expect(onThisDay(page).getByRole("article").getByRole("heading")).toHaveText([
    "1898 Radium is discovered",
    "1968 Apollo 8 orbits the Moon",
  ]);
});

test("Future year is dropped", async ({ page }) => {
  await scriptSection("On this day", {
    stories: [
      modelStory("A launch that has not happened yet", { year: thisYear + 1 }),
      modelStory("Apollo 8 orbits the Moon", { year: 1968 }),
    ],
  });

  await printTodaysEdition(page);

  await expect(story(page, /Apollo 8 orbits the Moon/)).toBeVisible();
  await expect(story(page, /A launch that has not happened yet/)).toHaveCount(0);
});

test("Same event as last year is dropped", async ({ page }) => {
  const apollo = "https://en.wikipedia.org/wiki/Apollo_8";
  await createEdition({
    date: zurichDay(-365),
    stories: [
      { section: "Zurich", headline: "Last year's good news" },
      {
        section: "On this day",
        headline: "Apollo 8 leaves for the Moon",
        year: 1968,
        sources: [{ publication: "Wikipedia", title: "Apollo 8", url: apollo }],
      },
    ],
  });
  await scriptSection("On this day", {
    stories: [
      modelStory("Apollo 8 orbits the Moon", { year: 1968, sources: [modelSource(apollo)] }),
      modelStory("Radium is discovered", { year: 1898 }),
    ],
  });

  await printTodaysEdition(page);

  await expect(story(page, /Radium is discovered/)).toBeVisible();
  await expect(story(page, /Apollo 8 orbits the Moon/)).toHaveCount(0);
});

test("Different events may share a source", async ({ page }) => {
  const day = "https://en.wikipedia.org/wiki/December_21";
  await createEdition({
    date: zurichDay(-365),
    stories: [
      { section: "Zurich", headline: "Last year's good news" },
      {
        section: "On this day",
        headline: "The first crossword puzzle is printed",
        year: 1913,
        sources: [{ publication: "Wikipedia", title: "December 21", url: day }],
      },
    ],
  });
  await scriptSection("On this day", {
    stories: [modelStory("Radium is discovered", { year: 1898, sources: [modelSource(day)] })],
  });

  await printTodaysEdition(page);

  await expect(onThisDay(page).getByRole("article", { name: /Radium is discovered/ })).toBeVisible();
});

test("On this day fails", async ({ page }) => {
  await failSection("On this day");

  await printTodaysEdition(page);

  await expect(onThisDay(page)).toHaveCount(0);
});
