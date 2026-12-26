import { PLAID_IOS_OAUTH_RETURN_PATH, PLAID_OAUTH_COLD_START_ROUTE } from "../../constants/bankConnections";
import { WEB_BASE_URL } from "../../constants/api";
import { GMAIL_CONNECT_RETURN_PATH, GMAIL_CONNECT_RETURN_URL } from "../../constants/gmailConnect";
import { isReturnPath } from "../../utils/isReturnPath";

const GMAIL_RETURNS = [GMAIL_CONNECT_RETURN_URL, `/${GMAIL_CONNECT_RETURN_PATH}`];
const PLAID_RETURNS = [`${WEB_BASE_URL}${PLAID_IOS_OAUTH_RETURN_PATH}`, PLAID_IOS_OAUTH_RETURN_PATH];

/**
 * Expo Router's hook for links that open the app, for the ones another part of the app answers, so the router
 * doesn't show "not found" for them. Android opens the app with Google's answer as well as handing it to the
 * sign-in browser's promise; useConnectGmail reads it. An OAuth bank opens the iPhone app with Plaid's universal
 * link; Plaid's SDK finishes Link from it. Either way the app stays where it is. Opened cold by Plaid's link,
 * Link's session is gone with the app, so it lands on Financial Accounts to connect again.
 */
export function redirectSystemPath({ path, initial }: { path: string; initial: boolean }): string | null {
  if (isReturnPath(path, GMAIL_RETURNS)) return null;
  if (isReturnPath(path, PLAID_RETURNS)) return initial ? PLAID_OAUTH_COLD_START_ROUTE : null;
  return path;
}
