import type { Page } from "@playwright/test";
import { holdRequests } from "./hold-requests";

/**
 * Opens ``path`` with the requests ``matches`` picks held, and returns once the
 * page has asked for one, so its loading skeleton is up. Booting the app on a
 * cold dev server can outlast an assertion's wait, so no assertion times it.
 *
 * The returned function lets the requests through and waits for the navigation.
 */
export async function openWithHeldRequests(
  page: Page,
  path: string,
  matches: (url: URL) => boolean,
): Promise<() => Promise<void>> {
  const release = await holdRequests(page, matches);
  const requested = page.waitForRequest((request) => matches(new URL(request.url())));
  const navigation = page.goto(path);
  await requested;
  return async () => {
    release();
    await navigation;
  };
}
