import type { Page } from "@playwright/test";
import { PLAID_LINK_SESSION_STORAGE_KEY } from "../../src/shared/lib/session-storage-keys";
import type { PlaidLinkSession } from "../../src/shared/types/plaid/plaid-link-session";

/**
 * Leaves a Plaid Link session waiting to be resumed, which is when /plaid-oauth
 * shows its loading state. Plaid's script is answered empty, so Link never
 * loads and the page stays there.
 */
export async function leavePlaidLinkUnfinished(page: Page): Promise<void> {
  const session: PlaidLinkSession = { linkToken: "link-sandbox-e2e", itemId: null };
  await page.route("https://cdn.plaid.com/**", (route) =>
    route.fulfill({ status: 200, contentType: "application/javascript", body: "" }),
  );
  await page.addInitScript(
    ([key, value]) => localStorage.setItem(key, value),
    [PLAID_LINK_SESSION_STORAGE_KEY, JSON.stringify(session)] as const,
  );
}
