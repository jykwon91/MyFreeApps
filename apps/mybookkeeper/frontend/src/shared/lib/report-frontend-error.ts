import {
  CLIENT_ERROR_MESSAGE_MAX_LENGTH,
  CLIENT_ERROR_NO_MESSAGE,
  CLIENT_ERROR_SCREEN_MAX_LENGTH,
  CLIENT_ERROR_SCREEN_PATTERN,
  CLIENT_ERROR_STACK_MAX_LENGTH,
  CLIENT_ERROR_TAG_VALUE_MAX_LENGTH,
} from "@platform/core/constants/clientErrors";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import type { ClientErrorTags } from "@platform/core/types/clientError/client-error-tags";
import { clientErrorRepeatKey } from "@platform/core/utils/clientErrorRepeatKey";
import { createClientErrorGate } from "@platform/core/utils/createClientErrorGate";
import { cutText } from "@platform/core/utils/cutText";
import { describeError } from "@platform/core/utils/describeError";
import { textIfValid } from "@platform/core/utils/textIfValid";
import { FRONTEND_ERRORS_PATH, FRONTEND_ERRORS_PER_PAGE_MAX } from "./frontend-error-constants";
import { TOKEN_STORAGE_KEY } from "./session-storage-keys";
import type { FrontendErrorInput } from "@/shared/types/system/frontend-error-input";

const gate = createClientErrorGate({ max: FRONTEND_ERRORS_PER_PAGE_MAX });
// The route pattern showing, from ReportedRoutes. Never the address: it can carry a token.
let screen: string | null = null;

function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

function messageOf({ description, error, message }: FrontendErrorInput): string {
  const described = error === undefined ? message : describeError(error);
  const text = description && described ? `${description}: ${described}` : (description ?? described);
  return cutText(text, CLIENT_ERROR_MESSAGE_MAX_LENGTH) ?? CLIENT_ERROR_NO_MESSAGE;
}

function cutTags(tags: ClientErrorTags | undefined): ClientErrorTags | undefined {
  if (!tags) return undefined;
  const cutDown: ClientErrorTags = {};
  for (const [key, value] of Object.entries(tags) as [keyof ClientErrorTags, string | undefined][]) {
    const kept = cutText(value, CLIENT_ERROR_TAG_VALUE_MAX_LENGTH);
    if (kept) cutDown[key] = kept;
  }
  return cutDown;
}

function buildReport(input: FrontendErrorInput): ClientErrorReport {
  return {
    platform: "web",
    kind: input.kind,
    message: messageOf(input),
    stack: cutText(input.error instanceof Error ? input.error.stack : undefined, CLIENT_ERROR_STACK_MAX_LENGTH),
    screen: textIfValid(screen, CLIENT_ERROR_SCREEN_MAX_LENGTH, CLIENT_ERROR_SCREEN_PATTERN),
    tags: cutTags(input.tags),
    occurred_at: new Date().toISOString(),
  };
}

function post(report: ClientErrorReport): void {
  const token = storedToken();
  try {
    fetch(FRONTEND_ERRORS_PATH, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(report),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // fetch itself threw (no network stack); nothing to do.
  }
}

/**
 * Sends one error to the server, signed in or not, so a failure on the sign-up page is seen too.
 * The token, when there is one, ties the report to the account. The same error again within a few
 * seconds isn't sent twice, and a page sends at most FRONTEND_ERRORS_PER_PAGE_MAX. Never throws,
 * and a failed send is dropped rather than reported, so it can't loop.
 */
export function reportFrontendError(input: FrontendErrorInput): void {
  if (gate.full()) return;
  try {
    const report = buildReport(input);
    if (gate.isRepeat(clientErrorRepeatKey(report), Date.now()) || !gate.take()) return;
    post(report);
  } catch {
    // A report that can't be made is dropped.
  }
}

/** The route pattern reports say the error happened on. ReportedRoutes keeps it current. */
export function setReportedScreen(pattern: string | null): void {
  screen = pattern;
}

/** Forgets the page's sent reports and screen. For tests. */
export function resetFrontendErrorReporting(): void {
  gate.reset();
  screen = null;
}

/** Reports the page's uncaught errors and unhandled promise rejections. */
export function installFrontendErrorReporting(): void {
  window.addEventListener("error", (event) => {
    reportFrontendError({ kind: "uncaught", error: event.error ?? undefined, message: event.message });
  });
  window.addEventListener("unhandledrejection", (event) => {
    reportFrontendError({ kind: "unhandled_rejection", error: event.reason as unknown });
  });
}
