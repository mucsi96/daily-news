import type { Page } from "@playwright/test";
import { zurichDay } from "../dates.ts";
import { createEdition } from "../db.ts";
import { expect, test } from "../fixtures.ts";
import {
  failAll,
  failSection,
  holdAnswers,
  modelSource,
  modelStory,
  recordedRequests,
  releaseAnswers,
  scriptSection,
} from "../openai.ts";

const story = (page: Page, headline: string) => page.getByRole("article", { name: headline });
const printTodaysEdition = (page: Page) => page.getByRole("button", { name: "Mai szám elkészítése" });
const tryAgain = (page: Page) => page.getByRole("button", { name: "Újrapróbálás" });

/** The front page checks every 5 seconds while an edition is being made. */
const untilPrinted = { timeout: 15_000 };

const words = (count: number) => Array.from({ length: count }, () => "word").join(" ");

test("Start the first edition", async ({ page }) => {
  await scriptSection("Birmensdorf", { stories: [modelStory("Village choir fills the church")] });
  await holdAnswers();

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(page.getByRole("heading", { name: "A mai szám még a nyomdában van." })).toBeVisible();
  await releaseAnswers();
  await expect(story(page, "Village choir fills the church")).toBeVisible(untilPrinted);
  await expect(page.getByText("1. szám", { exact: true })).toBeVisible();
  await expect(page.getByRole("button", { name: "Mai szám elkészítése" })).toHaveCount(0);
});

test("Start today's edition next to yesterday's", async ({ page }) => {
  await createEdition({ date: zurichDay(-1), stories: [{ section: "Zurich", headline: "Yesterday's good news" }] });
  await scriptSection("Zurich", { stories: [modelStory("Lake swimmers greet the winter sun")] });

  await page.goto("/");
  await expect(story(page, "Yesterday's good news")).toBeVisible();
  await printTodaysEdition(page).click();

  await expect(story(page, "Lake swimmers greet the winter sun")).toBeVisible(untilPrinted);
  await expect(page.getByText("2. szám", { exact: true })).toBeVisible();
});

test("Try again after a failure", async ({ page }) => {
  await createEdition({ date: zurichDay(), status: "failed" });
  await scriptSection("Hungary", { stories: [modelStory("Budapest opens a rooftop garden")] });

  await page.goto("/");
  await tryAgain(page).click();

  await expect(story(page, "Budapest opens a rooftop garden")).toBeVisible(untilPrinted);
  await expect(tryAgain(page)).toHaveCount(0);
});

test("Invented source is dropped", async ({ page }) => {
  await scriptSection("Zurich", {
    stories: [
      modelStory("Tram drivers knit scarves for the zoo", {
        sources: [modelSource("https://zoo.example.com/scarves", { publication: "Zoo News" })],
      }),
      modelStory("Lake swimmers greet the winter sun", {
        sources: [
          modelSource("https://lake.example.com/winter-swim", { publication: "Lake Gazette" }),
          modelSource("https://city.example.com/swimmers/", { publication: "City Herald" }),
        ],
      }),
    ],
    searchResults: ["https://lake.example.com/winter-swim", "https://zoo.example.com/"],
    citations: ["https://city.example.com/swimmers?utm_source=openai"],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  const swimmers = story(page, "Lake swimmers greet the winter sun");
  await expect(swimmers).toBeVisible(untilPrinted);
  await expect(story(page, "Tram drivers knit scarves for the zoo")).toHaveCount(0);
  await expect(swimmers.getByRole("link", { name: "Lake Gazette" })).toHaveAttribute(
    "href",
    "https://lake.example.com/winter-swim",
  );
  await expect(swimmers.getByRole("link", { name: "City Herald" })).toHaveAttribute(
    "href",
    "https://city.example.com/swimmers/",
  );
});

test("Story without sources is dropped", async ({ page }) => {
  await scriptSection("Europe", {
    stories: [modelStory("A story without sources", { sources: [] }), modelStory("Night trains return to the Alps")],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Night trains return to the Alps")).toBeVisible(untilPrinted);
  await expect(story(page, "A story without sources")).toHaveCount(0);
});

test("Overlong story is dropped", async ({ page }) => {
  await scriptSection("Switzerland", {
    stories: [
      modelStory("Glacier choir sings for four hundred words", { paragraphs: [words(200), words(200)] }),
      modelStory("Mountain village opens a free library"),
    ],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Mountain village opens a free library")).toBeVisible(untilPrinted);
  await expect(story(page, "Glacier choir sings for four hundred words")).toHaveCount(0);
});

test("Inline citation links its source", async ({ page }) => {
  const source = "https://birmensdorfer.ch/getroffen/";
  await scriptSection("Birmensdorf", {
    stories: [
      modelStory("Gymnast leads the village club", {
        paragraphs: [`She competed at a Swiss championship. ([birmensdorfer.ch](${source}?utm_source=openai))`],
        sources: [modelSource(source, { publication: "Birmensdorfer" })],
      }),
    ],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  const article = story(page, "Gymnast leads the village club");
  await expect(article.getByRole("paragraph").filter({ hasText: "championship" })).toHaveText(
    "She competed at a Swiss championship. (birmensdorfer.ch)",
    untilPrinted,
  );
  await expect(article.getByRole("link", { name: "birmensdorfer.ch" })).toHaveAttribute("href", source);
});

test("Citation of another page is removed", async ({ page }) => {
  const other = "https://ministry.example.com/crocodiles";
  await scriptSection("World", {
    stories: [
      modelStory("Crocodiles return to the river", {
        paragraphs: [`They swam off at once. ([ministry.example.com](${other}))`],
      }),
    ],
    citations: [other],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  const article = story(page, "Crocodiles return to the river");
  await expect(article.getByRole("paragraph").filter({ hasText: "swam" })).toHaveText(
    "They swam off at once.",
    untilPrinted,
  );
  await expect(article.getByRole("link", { name: "ministry.example.com" })).toHaveCount(0);
});

test("Old news is dropped", async ({ page }) => {
  await scriptSection("Europe", {
    stories: [
      modelStory("Old news of a bridge festival", {
        sources: [modelSource("https://news.example.com/bridge-festival", { publishedOn: zurichDay(-6) })],
      }),
      modelStory("Night trains return to the Alps"),
    ],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Night trains return to the Alps")).toBeVisible(untilPrinted);
  await expect(story(page, "Old news of a bridge festival")).toHaveCount(0);
});

test("Village news may be older", async ({ page }) => {
  await scriptSection("Birmensdorf", {
    stories: [
      modelStory("Village choir fills the church", {
        sources: [modelSource("https://news.example.com/village-choir", { publishedOn: zurichDay(-11) })],
      }),
    ],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Village choir fills the church")).toBeVisible(untilPrinted);
});

test("Story told yesterday is dropped", async ({ page }) => {
  await createEdition({
    date: zurichDay(-1),
    stories: [
      {
        section: "Zurich",
        headline: "Choir sings in the old town",
        sources: [{ publication: "Zurich Herald", title: "Choir", url: "https://example.ch/choir" }],
      },
    ],
  });
  await scriptSection("Zurich", {
    stories: [
      modelStory("Choir sings in the old town again", { sources: [modelSource("https://example.ch/choir")] }),
      modelStory("Lake swimmers greet the winter sun"),
    ],
  });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Lake swimmers greet the winter sun")).toBeVisible(untilPrinted);
  await expect(story(page, "Choir sings in the old town again")).toHaveCount(0);
});

test("Highest rated story leads", async ({ page }) => {
  await scriptSection("Birmensdorf", { stories: [modelStory("Village choir fills the church", { rating: 3 })] });
  await scriptSection("Hungary", { stories: [modelStory("Budapest opens a rooftop garden", { rating: 5 })] });
  await scriptSection("Ukraine", { stories: [modelStory("Kyiv students build a solar bus stop", { rating: 5 })] });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(page.getByRole("article").first()).toHaveAccessibleName("Budapest opens a rooftop garden", untilPrinted);
  await expect(page.getByRole("region", { name: "Magyarország" })).toHaveCount(0);
  await expect(page.getByRole("region", { name: "Ukrajna" }).getByRole("article")).toHaveAccessibleName(
    "Kyiv students build a solar bus stop",
  );
});

test("One region fails", async ({ page }) => {
  await scriptSection("Zurich", { stories: [modelStory("Lake swimmers greet the winter sun")] });
  await failSection("Ukraine");

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Lake swimmers greet the winter sun")).toBeVisible(untilPrinted);
  await expect(page.getByRole("region", { name: "Ukrajna" })).toHaveCount(0);
  const ukraine = (await recordedRequests()).filter((request) => request.metadata.section === "ukraine");
  expect(ukraine).toHaveLength(2);
});

test("Region answers on its retry", async ({ page }) => {
  await scriptSection("Ukraine", { stories: [modelStory("Kyiv students build a solar bus stop")], failFirst: 1 });

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(story(page, "Kyiv students build a solar bus stop")).toBeVisible(untilPrinted);
});

test("Nothing usable", async ({ page }) => {
  await failAll();

  await page.goto("/");
  await printTodaysEdition(page).click();

  await expect(page.getByRole("heading", { name: "A mai számot nem sikerült kinyomtatni." })).toBeVisible(untilPrinted);
  await expect(tryAgain(page)).toBeVisible();
});
