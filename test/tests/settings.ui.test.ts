import type { Page } from "@playwright/test";
import { signIn, signOut } from "../auth.ts";
import { zurichDay } from "../dates.ts";
import { createEdition, createReader } from "../db.ts";
import { expect, test } from "../fixtures.ts";
import { whileServerStopped } from "../pod.ts";

const profileMenu = (page: Page) => page.getByRole("button", { name: "Profilmenü" });
const onThisDaySwitch = (page: Page) => page.getByRole("switch", { name: "Ezen a napon rovat" });
const regionsGroup = (page: Page) => page.getByRole("group", { name: "Régiók" });
const regionBox = (page: Page, name: string) => regionsGroup(page).getByRole("checkbox", { name });
const regionNames = ["Birmensdorf", "Zürich", "Svájc", "Európa", "Világ", "Magyarország", "Ukrajna"];
const topicsGroup = (page: Page) => page.getByRole("group", { name: "Témák" });
const topicChoices = (page: Page) => topicsGroup(page).getByRole("radiogroup");
const topicChoice = (page: Page, topic: string, choice: string) =>
  topicsGroup(page).getByRole("radiogroup", { name: topic, exact: true }).getByRole("radio", { name: choice });
const topicNames = [
  "Állatok",
  "Egészség és orvoslás",
  "Emberi történetek",
  "Energia",
  "Építőipar és építészet",
  "Étel és ital",
  "Gazdaság és üzlet",
  "Informatika és technológia",
  "Jótékonyság és önkéntesség",
  "Környezet és természet",
  "Közlekedés",
  "Közösség",
  "Művészet és kultúra",
  "Oktatás",
  "Sport",
  "Szórakozás",
  "Tudomány",
  "Utazás",
  "Űrkutatás",
  "Városok és lakhatás",
];

test("Open settings from the profile menu", async ({ page }) => {
  await page.goto("/");

  await expect(profileMenu(page)).toHaveText("TU");
  await profileMenu(page).click();
  await expect(page.getByRole("menu").getByText("Test User")).toBeVisible();
  await page.getByRole("menuitem", { name: "Beállítások" }).click();

  await expect(page).toHaveURL("/settings");
  await expect(page.getByRole("heading", { name: "Beállítások" })).toBeVisible();
});

test("Settings page leads back to the paper", async ({ page }) => {
  await createEdition({ date: "2026-12-21" });

  await page.goto("/settings");
  await profileMenu(page).click();
  await expect(page.getByRole("menuitem", { name: "Beállítások" })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Nyomtatás" })).toBeHidden();
  await page.keyboard.press("Escape");
  await page.getByRole("link", { name: "Vissza az újsághoz" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("2026. december 21., hétfő")).toBeVisible();
});

test("Default settings", async ({ page }) => {
  await page.goto("/settings");

  await expect(regionsGroup(page).getByRole("checkbox")).toHaveCount(regionNames.length);
  for (const [index, name] of regionNames.entries()) {
    await expect(regionsGroup(page).getByRole("checkbox").nth(index)).toHaveAccessibleName(name);
    await expect(regionBox(page, name)).toBeChecked();
  }
  for (const name of topicNames) {
    await expect(topicChoice(page, name, "Semleges")).toBeChecked();
  }
  await expect(onThisDaySwitch(page)).toBeChecked();
});

test("Topic list", async ({ page }) => {
  await page.goto("/settings");

  await expect(topicChoices(page)).toHaveCount(topicNames.length);
  for (const [index, name] of topicNames.entries()) {
    const choices = topicChoices(page).nth(index);
    await expect(choices).toHaveAccessibleName(name);
    const radios = choices.getByRole("radio");
    await expect(radios).toHaveCount(3);
    for (const [position, choice] of ["Előnyben", "Semleges", "Kizárva"].entries()) {
      await expect(radios.nth(position)).toHaveAccessibleName(choice);
    }
  }
});

test("Prefer and exclude topics", async ({ page }) => {
  await page.goto("/settings");

  await topicChoice(page, "Sport", "Előnyben").click();
  await expect(page.getByRole("status")).toHaveText("Mentve");
  await topicChoice(page, "Építőipar és építészet", "Kizárva").click();
  await expect(topicChoice(page, "Építőipar és építészet", "Kizárva")).toBeChecked();
  await expect(page.getByRole("status")).toHaveText("Mentve");
  await page.reload();

  await expect(topicChoice(page, "Sport", "Előnyben")).toBeChecked();
  await expect(topicChoice(page, "Építőipar és építészet", "Kizárva")).toBeChecked();
  for (const name of topicNames.filter((name) => name !== "Sport" && name !== "Építőipar és építészet")) {
    await expect(topicChoice(page, name, "Semleges")).toBeChecked();
  }
});

test("Leave out a region", async ({ page }) => {
  await page.goto("/settings");

  await regionBox(page, "Ukrajna").click();
  await expect(page.getByRole("status")).toHaveText("Mentve");
  await page.reload();

  await expect(regionBox(page, "Ukrajna")).not.toBeChecked();
  for (const name of regionNames.filter((name) => name !== "Ukrajna")) {
    await expect(regionBox(page, name)).toBeChecked();
  }
});

test("The last region stays on", async ({ page }) => {
  await createReader({ subject: "owner", regions: ["Zurich"] });

  await page.goto("/settings");

  await expect(regionBox(page, "Zürich")).toBeChecked();
  await expect(regionBox(page, "Zürich")).toBeDisabled();
  await expect(regionBox(page, "Ukrajna")).toBeEnabled();
});

test("Change after publishing", async ({ page }) => {
  await createEdition({
    date: zurichDay(),
    stories: [
      { section: "Zurich", headline: "Lake swimmers greet the winter sun", lead: true },
      { section: "Ukraine", headline: "Kyiv choir tours the country" },
    ],
  });

  await page.goto("/settings");
  await regionBox(page, "Ukrajna").click();
  await expect(page.getByRole("status")).toHaveText("Mentve");
  await page.getByRole("link", { name: "Vissza az újsághoz" }).click();

  await expect(page.getByRole("region", { name: "Ukrajna" })).toBeVisible();
});

test("Switch off On this day", async ({ page }) => {
  await page.goto("/settings");
  await expect(onThisDaySwitch(page)).toBeChecked();

  await onThisDaySwitch(page).click();
  await expect(page.getByRole("status")).toHaveText("Mentve");
  await page.reload();

  await expect(onThisDaySwitch(page)).not.toBeChecked();
});

test("Change is saved", async ({ page }) => {
  await page.goto("/settings");

  await regionBox(page, "Svájc").click();

  await expect(page.getByRole("status")).toHaveText("Mentve");
});

test("Saving fails", async ({ page }) => {
  await page.goto("/settings");
  await expect(regionBox(page, "Ukrajna")).toBeChecked();

  await whileServerStopped(async () => {
    await regionBox(page, "Ukrajna").click();

    await expect(page.getByRole("alert")).toHaveText("A módosítást nem sikerült menteni.");
    await expect(regionBox(page, "Ukrajna")).toBeChecked();
  });
});

test("Each reader has their own settings", async ({ page, context }) => {
  await createReader({ subject: "owner", onThisDay: false });
  await signOut(context);
  await signIn(context, { user: "reader" });

  await page.goto("/settings");

  await expect(onThisDaySwitch(page)).toBeChecked();
});
