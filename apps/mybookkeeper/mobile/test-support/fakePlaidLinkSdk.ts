import type { LinkEvent, LinkExit, LinkSuccess, LinkTokenConfiguration, PlaidLinkSession } from "react-native-plaid-link-sdk";

/**
 * Stands in for react-native-plaid-link-sdk, a native module that doesn't exist under Jest (jest/plaidLinkSdk.js
 * maps it here). It keeps each Link session the app starts, so a test can finish or leave Link as Plaid would.
 */
interface FakePlaidLink {
  sessions: LinkTokenConfiguration[];
  /** The tokens whose Link was shown. */
  opened: string[];
  /** The next session fails to start, as the native module does when it can't build Link. */
  failNextCreate: Error | null;
  /** The next session doesn't settle until `finishLoading` is called, as when Link is slow to load; its callbacks can still be called. */
  hangNextCreate: boolean;
  /** Lets a held session settle, as Link does once it has loaded. */
  finishLoading: () => void;
}

export const fakePlaidLink: FakePlaidLink = { sessions: [], opened: [], failNextCreate: null, hangNextCreate: false, finishLoading: () => undefined };

export function resetFakePlaidLink(): void {
  fakePlaidLink.sessions = [];
  fakePlaidLink.opened = [];
  fakePlaidLink.failNextCreate = null;
  fakePlaidLink.hangNextCreate = false;
  fakePlaidLink.finishLoading = () => undefined;
}

export async function createPlaidLinkSession(config: LinkTokenConfiguration): Promise<PlaidLinkSession> {
  const failure = fakePlaidLink.failNextCreate;
  if (failure) {
    fakePlaidLink.failNextCreate = null;
    throw failure;
  }
  fakePlaidLink.sessions.push(config);
  const session: PlaidLinkSession = {
    open: async () => {
      fakePlaidLink.opened.push(config.token);
    },
  };
  if (!fakePlaidLink.hangNextCreate) return session;
  fakePlaidLink.hangNextCreate = false;
  return new Promise<PlaidLinkSession>((resolve) => {
    fakePlaidLink.finishLoading = () => resolve(session);
  });
}

function lastSession(): LinkTokenConfiguration {
  const session = fakePlaidLink.sessions.at(-1);
  if (!session) throw new Error("No Plaid Link session was started");
  return session;
}

export function finishLink(success: LinkSuccess): void {
  lastSession().onSuccess(success);
}

/** A Link error as Plaid sends it: its code and type are plain strings, which the SDK's types name as enums. */
interface FakeLinkError {
  errorCode: string;
  errorType: string;
  displayMessage?: string;
}

/** Leaving Link as the native side reports it: iOS and Android both send an empty error object when the person backs out. */
export function leaveLink(error?: FakeLinkError): void {
  const exit = {
    error: error ? { errorMessage: "", ...error } : {},
    metadata: { linkSessionId: "session-1", requestId: "request-1" },
  } as unknown as LinkExit;
  lastSession().onExit(exit);
}

/** An event Link sends while it is open; the ERROR one carries the code of a failure Plaid's own error page then closes on. */
export function emitLinkEvent(eventName: string, metadata: { errorCode?: string; errorType?: string; errorMessage?: string } = {}): void {
  const event = { eventName, metadata: { linkSessionId: "session-1", requestId: "request-1", ...metadata } } as unknown as LinkEvent;
  lastSession().onEvent(event);
}

/** What Link returns for a bank with these accounts, as the native side sends it: strings, "" for none. */
export function aLinkSuccess(accounts: { id: string; name: string; mask: string; type: string; subtype: string }[], bank = "Test Bank"): LinkSuccess {
  return {
    publicToken: "public-sandbox-1",
    metadata: { institution: { id: "ins_1", name: bank }, accounts, linkSessionId: "session-1" },
  } as unknown as LinkSuccess;
}
