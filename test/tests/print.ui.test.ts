import type { Page } from "@playwright/test";
import { PDFParse } from "pdf-parse";
import { createEdition, type Section, type StoryFixture } from "../db.ts";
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
  await page.getByRole("button", { name: "Nyomtatás" }).click();

  await expect
    .poll(() => page.evaluate(() => (window as Window & { printCalls?: number }).printCalls))
    .toBe(1);
});

test("Controls hidden in print", async ({ page }) => {
  await createThreeEditions();

  await page.goto("/editions/2026-12-20");
  await expect(page.getByRole("button", { name: "Nyomtatás" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Profilmenü" })).toBeVisible();
  await page.emulateMedia({ media: "print" });

  await expect(page.getByRole("heading", { level: 1, name: "Daily News" })).toBeVisible();
  await expect(story(page, choir.headline)).toBeVisible();
  await expect(story(page, choir.headline).getByRole("link", { name: "Limmattaler Zeitung" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Nyomtatás" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Előző szám" })).toBeHidden();
  await expect(page.getByRole("link", { name: "Következő szám" })).toBeHidden();
  await expect(page.getByRole("button", { name: "Profilmenü" })).toBeHidden();
});

test("Today's notice hidden in print", async ({ page }) => {
  const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Zurich" }).format(new Date());
  await createEdition({ date: "2026-01-01", stories: [choir] });
  await createEdition({ date: today, status: "failed" });

  await page.goto("/");
  await expect(page.getByRole("status")).toHaveText("A mai számot nem sikerült kinyomtatni.");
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
  await expect(story(page, choir.headline).getByText("Források", { exact: true })).toHaveCSS("color", black);
  await expect(story(page, choir.headline).getByRole("link", { name: "Limmattaler Zeitung" })).toHaveCSS(
    "color",
    black,
  );
  const onThisDay = region(page, "Ezen a napon");
  await expect(onThisDay).toHaveCSS("background-color", /rgba\(0, 0, 0, 0\)|rgb\(255, 255, 255\)/);
  await expect(onThisDay).toHaveCSS("border-top-color", black);
});

// Hungarian words are longer than English ones, and its compounds are among the longest words a column
// has to hyphenate, so the filler mixes both.
const words = (
  "Az önkéntesek szombat reggel közösségi kertet nyitottak a településen. A szomszédok magokat, " +
  "szerszámokat és meleg levest hoztak, a gyerekek pedig táblákat festettek minden ágyáshoz. " +
  "A polgármester megköszönte a környezetvédelmi egyesület és az önkormányzati képviselő-testület " +
  "segítségét. Helyi zenészek játszottak naplementéig, a családok kenyeret, sajtot és történeteket " +
  "osztottak meg egymással a völgyről. A tömegközlekedési vállalat különjáratokat indított, és " +
  "a legelkötelezettebb kertbarátokat a településfejlesztési hagyomány szerint ünnepelték."
).split(" ");

/** `count` words of readable filler, starting at word `offset`. */
const filler = (count: number, offset: number) =>
  Array.from({ length: count }, (_, i) => words[(offset + i) % words.length]).join(" ");

const publications = ["Limmattaler Zeitung", "Neue Zürcher Zeitung", "Tages-Anzeiger", "Schweizer Radio und Fernsehen"];

/**
 * A story at the longest the generation keeps: a 90-character headline, a 140-character deck,
 * four paragraphs of 45 words (180 words) and four sources.
 */
function longest(section: Section, index: number, extra: Partial<StoryFixture> = {}): StoryFixture {
  const offset = index * 7;
  return {
    section,
    headline: filler(20, offset).slice(0, 90),
    deck: filler(30, offset + 3).slice(0, 140),
    paragraphs: [0, 1, 2, 3].map((n) => filler(45, offset + n * 45)),
    sources: publications.map((publication, n) => ({
      publication,
      title: `${section} story ${index}, source ${n + 1}`,
      url: `https://news${n + 1}.example.com/${index}`,
    })),
    ...extra,
  };
}

test("Full edition page count", async ({ page }) => {
  // The lead is one of its region's two stories, so the largest edition has 14 regional stories.
  const regions: Section[] = ["Birmensdorf", "Zurich", "Switzerland", "Europe", "World", "Hungary", "Ukraine"];
  await createEdition({
    date: "2026-12-20",
    stories: [
      ...regions.flatMap((region, r) => [
        longest(region, 2 * r, { lead: r === 0 }),
        longest(region, 2 * r + 1),
      ]),
      ...[1924, 1968, 1999].map((year, i) => longest("On this day", 14 + i, { year })),
    ],
  });

  await page.goto("/editions/2026-12-20");
  await expect(page.getByRole("article")).toHaveCount(17);
  const pdf = await page.pdf({ preferCSSPageSize: true });

  // Two sheets, printed on both sides.
  const { total } = await new PDFParse({ data: pdf }).getInfo();
  expect(total).toBeLessThanOrEqual(4);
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

test("Inline citations are not printed", async ({ page }) => {
  const cited = "The church was full on Sunday evening.";
  await createEdition({
    date: "2026-12-20",
    stories: [{ ...choir, paragraphs: [`${cited} ([birmensdorfer.ch](https://birmensdorfer.ch/choir/))`] }],
  });

  await page.goto("/editions/2026-12-20");
  await expect(story(page, choir.headline).getByRole("link", { name: "birmensdorfer.ch" })).toBeVisible();
  const pdf = await page.pdf({ preferCSSPageSize: true });

  const { text } = await new PDFParse({ data: pdf }).getText();
  // Hungarian hyphenation may break a word at the end of a line ("Sun- day").
  expect(text.replace(/-\s+/g, "").replace(/\s+/g, " ")).toContain(cited);
  expect(text).not.toContain("birmensdorfer.ch");
});
