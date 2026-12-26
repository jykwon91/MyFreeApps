import { TRANSACTION_SCOPE_LABELS, TRANSACTION_SCOPES } from "@mybookkeeper/api-client/constants/transactionScopes";
import type { LinkError, LinkExitMetadata } from "react-native-plaid-link-sdk";

/**
 * Where an OAuth bank sends the iPhone back to Plaid Link: a universal link the app claims (app.json
 * `ios.associatedDomains`, the website's apple-app-site-association) and the server sends as
 * `redirect_uri` (`PLAID_IOS_OAUTH_REDIRECT_PATH`). Plaid's SDK finishes Link from it.
 */
export const PLAID_IOS_OAUTH_RETURN_PATH = "/mobile/plaid-oauth";

/** The host the app's universal link is tied to: app.json's ios.associatedDomains, fixed at build time. Not WEB_BASE_URL, which EXPO_PUBLIC_WEB_BASE_URL can point elsewhere while iOS still opens the app only for this host. */
export const PLAID_IOS_OAUTH_RETURN_HOST = "mybookkeeper.myfreeapps.org";

/** Where a cold start from that link lands: Link's session ended with the app, so the person connects again here. */
export const PLAID_OAUTH_COLD_START_ROUTE = "/financial-accounts";

/** The phone's own words around Plaid Link; the ones the website says too are `PLAID_MESSAGES` in the api-client. */
export const BANK_CONNECTION_MESSAGES = {
  loadFailed: "I couldn't load your connected banks.",
  tryAgain: "Try again",
  retrying: "Trying again...",
  connectHint: "Connect a bank and its accounts and transactions come in on their own.",
  reconnectLabel: (bank: string) => `Reconnect ${bank}`,
  rowLabel: (bank: string, accounts: string, note: string) => `${bank}, ${accounts}, ${note}`,
  matchAccountsFailed: "I couldn't load your accounts, so I can't suggest which ones these are yet.",
  matchAccountsRetry: "Load my accounts again",
  cancel: "Cancel",
  linkStopped: "The bank connection didn't finish.",
  linkRefused: "I couldn't start the bank connection. Please try again.",
  signInRefused: "Your bank didn't accept that sign-in. Please try again.",
  signInUnfinished: "The bank sign-in didn't finish. Please try again.",
  bankLocked: "Your bank has locked this sign-in. Unlock it with your bank, then try again.",
  noAccounts: "That bank has no accounts I can bring in.",
  bankUnavailable: "That bank isn't answering right now. Try again later.",
  tooManyTries: "Too many tries just now. Wait a few minutes, then try again.",
  serviceTrouble: "The bank connection service is having trouble. Try again in a few minutes.",
  connectionGone: "That bank connection is gone. I've reloaded the list.",
  alreadyDisconnected: "That bank was already disconnected. I've reloaded the list.",
  syncViewOnly: "You have view-only access, so I can't sync this bank.",
  disconnectViewOnly: "You have view-only access, so I can't disconnect this bank.",
  disconnectConfirm: "Disconnect",
  disconnectLabel: (bank: string) => `Disconnect ${bank}`,
  syncLabel: (bank: string) => `Sync ${bank} now`,
  addInvestmentsLabel: (bank: string) => `Add the investments at ${bank}`,
  disconnecting: "Disconnecting...",
} as const;

export const BANK_CONNECTION_SKELETON_ROWS = ["a", "b"];

/** The account choice that adds the bank account as a new one; account ids are UUIDs, so it can't be one. */
export const NEW_ACCOUNT_CHOICE = "new";

/** The ways a new bank account's transactions can be filed. */
export const PLAID_SCOPE_CHOICES = TRANSACTION_SCOPES.map((scope) => ({ value: scope, label: TRANSACTION_SCOPE_LABELS[scope] }));

/** Closing the account step drops the bank Link just connected, so it asks first. */
export const LEAVE_MATCH_COPY = {
  discardTitle: "Stop connecting this bank?",
  discardBody: "Its accounts won't be added. You can connect it again later.",
  keepEditing: "Keep connecting",
  discard: "Stop",
} as const;

/**
 * The codes and types Plaid Link exits with that the phone words on its own
 * (https://plaid.com/docs/errors/). Any other is reported and shown in Plaid's own words.
 */
export const PLAID_LINK_ERROR_CODES = {
  invalidLinkToken: "INVALID_LINK_TOKEN",
  itemLocked: "ITEM_LOCKED",
  noAccounts: "NO_ACCOUNTS",
  signInRefused: ["INVALID_CREDENTIALS", "INVALID_MFA", "ITEM_LOGIN_REQUIRED"],
  /** The person left the bank's own sign-in, or didn't let it share the accounts. */
  signInUnfinished: "INSUFFICIENT_CREDENTIALS",
  /** The bank is down for now; other institution errors (one Plaid no longer supports) aren't worth a retry. */
  bankUnavailable: ["INSTITUTION_DOWN", "INSTITUTION_NOT_RESPONDING", "INSTITUTION_NOT_AVAILABLE"],
} as const;

export const PLAID_LINK_ERROR_TYPES = {
  rateLimit: "RATE_LIMIT_EXCEEDED",
  api: "API_ERROR",
} as const;

/** Link's event names the app reads. */
export const PLAID_LINK_EVENT_NAMES = { error: "ERROR" } as const;

/** Reports of Plaid Link failures carry these, so every one can be found by them. */
export const PLAID_REPORT = {
  exitDescription: (error: Pick<LinkError, "errorType" | "errorCode">, metadata: Pick<LinkExitMetadata, "requestId" | "linkSessionId">) =>
    `Plaid Link exited with ${error.errorType} ${error.errorCode} (request ${metadata.requestId}, link session ${metadata.linkSessionId})`,
  openDescription: "Plaid Link couldn't open",
  openCode: "plaid_link_open_failed",
  openTags: { provider: "plaid", operation: "plaid_link_open" },
  exitTags: { provider: "plaid", operation: "plaid_link_exit" },
  loadTimeoutDescription: "Plaid Link didn't load or answer in time",
  loadTimeoutCode: "plaid_link_load_timeout",
  noAccountsDescription: "Plaid Link succeeded with no accounts",
  noAccountsCode: "plaid_link_no_accounts",
} as const;

/**
 * How long Link may take to load before the app gives up on it. Plaid's SDK settles its session only once Link
 * has loaded, and on Android a token Link refuses reports nothing until Link is shown, so without a limit the
 * button could spin for good.
 */
export const PLAID_LINK_LOAD_TIMEOUT_MS = 30_000;
