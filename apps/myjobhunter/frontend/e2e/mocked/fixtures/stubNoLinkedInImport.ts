import type { Page } from "@playwright/test";
import { json } from "@platform/ui/test-support/mockResponse";

/** A user who has imported no LinkedIn connections, so nothing about them shows. */
export async function stubNoLinkedInImport(page: Page): Promise<void> {
  await page.route(/\/api\/linkedin-connections\/summary$/, (route) => route.fulfill(json({ count: 0, imported_at: null })));
}
