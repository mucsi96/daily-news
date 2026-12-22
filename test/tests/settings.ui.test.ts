import type { Page } from "@playwright/test";
import { signIn, signOut } from "../auth.ts";
import { createEdition, createReader } from "../db.ts";
import { expect, test } from "../fixtures.ts";
import { whileServerStopped } from "../pod.ts";

const profileMenu = (page: Page) => page.getByRole("button", { name: "Profilmenü" });
const onThisDaySwitch = (page: Page) => page.getByRole("switch", { name: "Ezen a napon rovat" });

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
  await page.getByRole("link", { name: "Vissza az újsághoz" }).click();

  await expect(page).toHaveURL("/");
  await expect(page.getByText("2026. december 21., hétfő")).toBeVisible();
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

  await onThisDaySwitch(page).click();

  await expect(page.getByRole("status")).toHaveText("Mentve");
});

test("Saving fails", async ({ page }) => {
  await page.goto("/settings");
  await expect(onThisDaySwitch(page)).toBeChecked();

  await whileServerStopped(async () => {
    await onThisDaySwitch(page).click();

    await expect(page.getByRole("alert")).toHaveText("A módosítást nem sikerült menteni.");
    await expect(onThisDaySwitch(page)).toBeChecked();
  });
});

test("Each reader has their own settings", async ({ page, context }) => {
  await createReader({ subject: "owner", onThisDay: false });
  await signOut(context);
  await signIn(context, { user: "reader" });

  await page.goto("/settings");

  await expect(onThisDaySwitch(page)).toBeChecked();
});
