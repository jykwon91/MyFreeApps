/**
 * MyQuickList's store pages (privacy policy, support), rendered the way
 * production serves them: under the myfreeapps.org CSP, so a script or inline
 * style would fail here.
 */
import { test, expect } from "@playwright/test";
import { ORIGIN, serveLikeProduction } from "./production-server";

const PAGES = [
  { path: "/myquicklist/privacy/", title: /MyQuickList privacy policy/, heading: "MyQuickList privacy policy" },
  { path: "/myquicklist/support/", title: /MyQuickList support/, heading: "MyQuickList support" },
];

test.beforeEach(async ({ page }) => {
  await serveLikeProduction(page);
});

for (const { path, title, heading } of PAGES) {
  test(`${path} renders under the production CSP with no console errors`, async ({ page }) => {
    const errors: string[] = [];
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push(msg.text());
    });

    await page.goto(`${ORIGIN}${path}`);

    await expect(page).toHaveTitle(title);
    await expect(page.getByRole("heading", { level: 1 })).toHaveText(heading);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", /.+/);
    expect(errors).toEqual([]);
  });

  test(`${path} fits a phone screen and its links are 44px tall`, async ({ page }) => {
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`${ORIGIN}${path}`);

    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    );
    expect(overflow).toBe(0);
    for (const link of await page.locator(".doc-header a").all()) {
      expect((await link.boundingBox())?.height).toBeGreaterThanOrEqual(44);
    }
  });
}

test("the landing page links to both pages and they link to each other", async ({ page }) => {
  await page.goto(`${ORIGIN}/`);
  await page.getByRole("link", { name: "MyQuickList privacy policy" }).click();
  await expect(page).toHaveURL(`${ORIGIN}/myquicklist/privacy/`);

  await page.getByRole("navigation", { name: "MyQuickList pages" }).getByRole("link", { name: "Support" }).click();
  await expect(page).toHaveURL(`${ORIGIN}/myquicklist/support/`);

  await page.getByRole("link", { name: "MyFreeApps" }).first().click();
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Free apps, built by one developer.");
});

test("the support address is a mailto link on the support page only", async ({ page }) => {
  await page.goto(`${ORIGIN}/myquicklist/support/`);
  await expect(page.locator("a.support-email")).toHaveAttribute("href", /^mailto:mybookkeeper6@gmail\.com$/);

  await page.goto(`${ORIGIN}/myquicklist/privacy/`);
  await expect(page.locator('a[href^="mailto:"]')).toHaveCount(0);
});
