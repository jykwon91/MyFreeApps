/**
 * No-backend E2E: opening the app saves the browser's time zone to a profile that has none, so the
 * server can tell what day it is for follow-ups, and leaves a zone already saved alone.
 */
import type { Page } from "@playwright/test";
import { test, expect } from "@platform/ui/test-support/crashGuard";
import { json } from "@platform/ui/test-support/mockResponse";
import { stubSignedInShell } from "@platform/ui/test-support/mockSession";

test.use({ timezoneId: "America/Los_Angeles" });

async function stubProfile(page: Page, timezone: string | null): Promise<{ patched: unknown[] }> {
  let saved = timezone;
  const stub: { patched: unknown[] } = { patched: [] };
  await stubSignedInShell(page);
  await page.route(/\/api\/(applications|people)(\/[^?]*)?(\?|$)/, (route) => route.fulfill(json({ items: [], total: 0 })));
  await page.route("**/api/profile", (route) => {
    const request = route.request();
    if (request.method() === "PATCH") {
      stub.patched.push(request.postDataJSON());
      saved = (request.postDataJSON() as { timezone: string }).timezone;
    }
    return route.fulfill(json({ id: "profile-1", timezone: saved }));
  });
  return stub;
}

test("saves the browser's time zone to a profile that has none", async ({ page }) => {
  const stub = await stubProfile(page, null);
  await page.goto("/dashboard");
  await expect.poll(() => stub.patched).toEqual([{ timezone: "America/Los_Angeles" }]);
});

test("leaves a saved time zone alone", async ({ page }) => {
  const stub = await stubProfile(page, "Europe/London");
  const read = page.waitForResponse("**/api/profile");
  await page.goto("/dashboard");
  await read;
  // The next page is only reached once the app has rendered with the profile it just read.
  await page.getByRole("link", { name: "People" }).first().click();
  await expect(page).toHaveURL(/\/people$/);
  expect(stub.patched).toEqual([]);
});
