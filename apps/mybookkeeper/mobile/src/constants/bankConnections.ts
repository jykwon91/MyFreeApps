import type { LinkError, LinkExitMetadata } from "react-native-plaid-link-sdk";

/** The phone's own words around Plaid Link; the ones the website says too are `PLAID_MESSAGES` in the api-client. */
export const BANK_CONNECTION_MESSAGES = {
  loadFailed: "I couldn't load your connected banks.",
  tryAgain: "Try again",
  retrying: "Trying again...",
  connectHint: "Connect a bank and its accounts and transactions come in on their own.",
  reconnectLabel: (bank: string) => `Reconnect ${bank}`,
  rowLabel: (bank: string, accounts: string, note: string) => `${bank}, ${accounts}, ${note}`,
  matchAccountLabel: "Account",
  matchScopeLabel: "File transactions as",
  cancel: "Cancel",
  linkStopped: "The bank connection didn't finish.",
  linkExpired: "The bank connection timed out. Please try again.",
  signInRefused: "Your bank didn't accept that sign-in. Please try again.",
  bankLocked: "Your bank has locked this sign-in. Unlock it with your bank, then try again.",
  noAccounts: "That bank has no accounts I can bring in.",
  bankUnavailable: "That bank isn't answering right now. Try again later.",
  tooManyTries: "Too many tries just now. Wait a few minutes, then try again.",
  serviceTrouble: "The bank connection service is having trouble. Try again in a few minutes.",
  connectionGone: "That bank connection is gone. I've reloaded the list.",
  demo: "Demo workspaces can't connect a bank.",
} as const;

export const BANK_CONNECTION_SKELETON_ROWS = ["a", "b"];

/** The account choice that adds the bank account as a new one; account ids are UUIDs, so it can't be one. */
export const NEW_ACCOUNT_CHOICE = "new";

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
  signInRefused: ["INVALID_CREDENTIALS", "INVALID_MFA", "ITEM_LOGIN_REQUIRED", "INSUFFICIENT_CREDENTIALS"],
} as const;

export const PLAID_LINK_ERROR_TYPES = {
  institution: "INSTITUTION_ERROR",
  rateLimit: "RATE_LIMIT_EXCEEDED",
  api: "API_ERROR",
} as const;

/** Reports of Plaid Link failures carry these, so every one can be found by them. */
export const PLAID_REPORT = {
  provider: "plaid",
  exitDescription: (error: Pick<LinkError, "errorType" | "errorCode">, metadata: Pick<LinkExitMetadata, "requestId" | "linkSessionId">) =>
    `Plaid Link exited with ${error.errorType} ${error.errorCode} (request ${metadata.requestId}, link session ${metadata.linkSessionId})`,
  exitOperation: "plaid_link_exit",
  openDescription: "Plaid Link couldn't open",
  openCode: "plaid_link_open_failed",
  openOperation: "plaid_link_open",
} as const;
