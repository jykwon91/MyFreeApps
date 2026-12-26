import type { PlaidLinkPlatform } from "./plaid-link-platform";

/**
 * Ask for a Plaid Link token. With ``item_id`` Link opens in update mode to
 * reconnect that bank; with ``add_investments`` too, to allow investment holdings on it.
 * ``platform`` defaults to the website on the server.
 */
export interface PlaidLinkTokenRequest {
  item_id?: string | null;
  add_investments?: boolean;
  platform?: PlaidLinkPlatform;
}
