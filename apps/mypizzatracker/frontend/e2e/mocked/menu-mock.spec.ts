/**
 * No-backend E2E for /menu: pizzas and toppings load with their prices and
 * 86 state, the skeleton has the page's two sections, a failed load offers a
 * retry, and the operator adds, edits and 86es rows, each sending the right
 * request and showing the result.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { measureBoxes } from "@platform/ui/test-support/layoutShift";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";
import { toast } from "@platform/ui/test-support/toast";
import { CARD } from "./constants/layoutSelectors";
import { apiPath } from "@platform/ui/test-support/apiPath";
import { pizzaIdAt, toppingIdAt } from "./fixtures/fixtureIds";
import { failReads, holdReads } from "@platform/ui/test-support/routeControls";
import { expectSameColumns, skeletonCards } from "./fixtures/skeletonLayout";
import { stubMenuApi } from "./fixtures/stubMenuApi";

const MENU_READ = apiPath(/^\/menu$/);

function section(page: Page, heading: string) {
  return page.getByRole("main").locator(CARD).filter({ has: page.getByRole("heading", { name: heading, level: 2 }) });
}

test.beforeEach(async ({ page }) => {
  await stubSignedInShell(page);
});

test("lists pizzas and toppings with prices, descriptions and which are 86'd", async ({ page }) => {
  await stubMenuApi(page);

  await page.goto("/menu");
  const pizzas = section(page, "Pizzas").getByRole("listitem");
  await expect(pizzas).toHaveCount(3);
  await expect(pizzas).toContainText(["Margherita$12.00Tomato, mozzarella, basil", "Pepperoni$14.50", "White Pie$13.00"]);
  const whitePie = pizzas.filter({ hasText: "White Pie" });
  await expect(whitePie.getByText("86'd", { exact: true })).toBeVisible();
  await expect(whitePie.getByRole("button", { name: "Un-86" })).toBeVisible();

  const toppings = section(page, "Toppings").getByRole("listitem");
  await expect(toppings).toHaveCount(2);
  await expect(toppings).toContainText(["Basilfree", "Mushrooms+$1.50"]);
});

test("the loading skeleton has the page's two sections, in their column", async ({ page }) => {
  await stubMenuApi(page);
  const gate = await holdReads(page, MENU_READ);

  try {
    await page.goto("/menu");
    const skeleton = skeletonCards(page);
    await expect(skeleton).toHaveCount(2);
    const boxes = await measureBoxes(skeleton);

    gate.release();
    await expect(skeleton).toHaveCount(0);
    await expectSameColumns(boxes, page.getByRole("main").locator(CARD));
    await expect(section(page, "Pizzas")).toBeVisible();
    await expect(section(page, "Toppings")).toBeVisible();
  } finally {
    gate.release();
  }
});

test("a failed load says so and Retry loads the menu", async ({ page }) => {
  await stubMenuApi(page);
  await failReads(page, MENU_READ);

  await page.goto("/menu");
  await expect(page.getByRole("heading", { name: "Could not load the menu" })).toBeVisible();
  await page.getByRole("button", { name: "Retry" }).click();

  await expect(section(page, "Pizzas").getByRole("listitem")).toHaveCount(3);
  await expect(page.getByRole("heading", { name: "Could not load the menu" })).toHaveCount(0);
});

test("adds a pizza, which the list then shows", async ({ page }) => {
  const writes = await stubMenuApi(page);

  await page.goto("/menu");
  const pizzas = section(page, "Pizzas");
  await pizzas.getByRole("button", { name: "Add pizza" }).click();
  await pizzas.getByLabel("Name").fill("Calabrese");
  await pizzas.getByLabel("Price").fill("15.25");
  await pizzas.getByLabel("Description").fill("Spicy salami");
  await pizzas.getByRole("button", { name: "Add", exact: true }).click();

  await expect(toast(page, "Pizza added")).toBeVisible();
  // The list is read back sorted by name, so the new pizza leads it.
  await expect(pizzas.getByRole("listitem")).toHaveCount(4);
  await expect(pizzas.getByRole("listitem")).toContainText(["Calabrese$15.25Spicy salami", "Margherita", "Pepperoni", "White Pie"]);
  expect(writes).toEqual([
    { method: "POST", path: "/menu/pizzas", body: { name: "Calabrese", price: "15.25", description: "Spicy salami" } },
  ]);
});

test("edits a pizza's price and 86es another", async ({ page }) => {
  const writes = await stubMenuApi(page);

  await page.goto("/menu");
  const rows = section(page, "Pizzas").getByRole("listitem");
  await expect(rows).toHaveCount(3);
  await expect(rows).toContainText(["Margherita", "Pepperoni", "White Pie"]);
  await rows.nth(1).getByRole("button", { name: "Edit" }).click();
  await rows.nth(1).getByLabel("Price").fill("15.00");
  await rows.nth(1).getByRole("button", { name: "Save" }).click();

  await expect(toast(page, "Updated")).toBeVisible();
  await expect(rows.nth(1)).toContainText("Pepperoni$15.00");

  await rows.nth(0).getByRole("button", { name: "86", exact: true }).click();
  await expect(toast(page, "86'd")).toBeVisible();
  await expect(rows.nth(0).getByText("86'd", { exact: true })).toBeVisible();
  await expect(rows.nth(0).getByRole("button", { name: "Un-86" })).toBeVisible();

  expect(writes).toEqual([
    { method: "PATCH", path: `/menu/pizzas/${pizzaIdAt(2)}`, body: { name: "Pepperoni", price: "15.00", description: null } },
    { method: "PATCH", path: `/menu/pizzas/${pizzaIdAt(1)}`, body: { active: false } },
  ]);
});

test("a blank, negative or over-precise price can't be added or saved, and sends nothing", async ({ page }) => {
  const writes = await stubMenuApi(page);

  await page.goto("/menu");
  const pizzas = section(page, "Pizzas");
  await pizzas.getByRole("button", { name: "Add pizza" }).click();
  await pizzas.getByLabel("Name").fill("Calabrese");
  const add = pizzas.getByRole("button", { name: "Add", exact: true });
  for (const [bad, message] of [["", "Enter a price"], ["-1", "Price can't be negative"], ["12.345", "Use at most 2 decimal places"]]) {
    await pizzas.getByLabel("Price").fill(bad);
    await expect(add).toBeDisabled();
    await expect(pizzas.getByRole("alert")).toHaveText(message);
  }
  await pizzas.getByLabel("Price").fill("12.35");
  await expect(add).toBeEnabled();

  const toppings = section(page, "Toppings");
  const topping = toppings.getByRole("listitem").first();
  await topping.getByRole("button", { name: "Edit" }).click();
  await topping.getByLabel("Price delta").fill("0.125");
  await expect(topping.getByRole("button", { name: "Save" })).toBeDisabled();
  await expect(topping.getByRole("alert")).toHaveText("Use at most 2 decimal places");

  expect(writes).toEqual([]);
});

test("a pizza or topping name of only spaces can't be saved", async ({ page }) => {
  const writes = await stubMenuApi(page);

  await page.goto("/menu");
  for (const heading of ["Pizzas", "Toppings"]) {
    const row = section(page, heading).getByRole("listitem").first();
    await row.getByRole("button", { name: "Edit" }).click();
    await row.getByLabel("Name").fill("   ");
    await expect(row.getByRole("button", { name: "Save" })).toBeDisabled();
    await row.getByLabel("Name").fill(" Renamed ");
    await expect(row.getByRole("button", { name: "Save" })).toBeEnabled();
  }
  expect(writes).toEqual([]);
});

test("adds a topping with its price", async ({ page }) => {
  const writes = await stubMenuApi(page);

  await page.goto("/menu");
  const toppings = section(page, "Toppings");
  await toppings.getByRole("button", { name: "Add topping" }).click();
  await toppings.getByLabel("Name").fill("Jalapeño");
  await toppings.getByLabel("Price delta").fill("0.75");
  await toppings.getByRole("button", { name: "Add", exact: true }).click();

  await expect(toast(page, "Topping added")).toBeVisible();
  await expect(toppings.getByRole("listitem")).toHaveCount(3);
  await expect(toppings.getByRole("listitem")).toContainText(["Basilfree", "Jalapeño+$0.75", "Mushrooms+$1.50"]);
  expect(writes).toEqual([{ method: "POST", path: "/menu/toppings", body: { name: "Jalapeño", price_delta: "0.75" } }]);
});

test("cancelling a half-typed edit leaves the next edit starting from the saved values", async ({ page }) => {
  const writes = await stubMenuApi(page);

  await page.goto("/menu");
  for (const [heading, price, label] of [["Pizzas", "15.00", "Price"], ["Toppings", "2.00", "Price delta"]]) {
    const row = section(page, heading).getByRole("listitem").nth(1);
    await row.getByRole("button", { name: "Edit" }).click();
    await row.getByLabel("Name").fill("abandoned");
    await row.getByRole("button", { name: "Cancel" }).click();

    await row.getByRole("button", { name: "Edit" }).click();
    await expect(row.getByLabel("Name")).not.toHaveValue("abandoned");
    await row.getByLabel(label).fill(price);
    await row.getByRole("button", { name: "Save" }).click();
    // The editor closes only once this save has answered. Both saves toast "Updated", so the toast
    // can't say which one finished: the first one is still up during the second.
    await expect(row.getByRole("button", { name: "Edit" })).toBeVisible();
  }

  expect(writes).toEqual([
    { method: "PATCH", path: `/menu/pizzas/${pizzaIdAt(2)}`, body: { name: "Pepperoni", price: "15.00", description: null } },
    { method: "PATCH", path: `/menu/toppings/${toppingIdAt(2)}`, body: { name: "Mushrooms", price_delta: "2.00" } },
  ]);
});
