import {
  FRONTEND_ERROR_MESSAGE_MAX_LENGTH,
  FRONTEND_ERROR_NO_MESSAGE,
  FRONTEND_ERROR_SCREEN_MAX_LENGTH,
  FRONTEND_ERROR_STACK_MAX_LENGTH,
  FRONTEND_ERRORS_PATH,
} from "./frontend-error-constants";
import { TOKEN_STORAGE_KEY } from "./session-storage-keys";
import type { FrontendErrorReport } from "@/shared/types/system/frontend-error-report";

function cut(text: string | undefined, max: number): string | undefined {
  return text ? text.slice(0, max) : undefined;
}

function storedToken(): string | null {
  try {
    return localStorage.getItem(TOKEN_STORAGE_KEY);
  } catch {
    return null;
  }
}

/**
 * Sends one error to the server, signed in or not, so a failure on the sign-up page is seen too.
 * The token, when there is one, ties the report to the account. Never throws, and a failed send
 * is dropped rather than reported, so it can't loop.
 */
export function reportFrontendError(report: Omit<FrontendErrorReport, "platform" | "screen">): void {
  const body: FrontendErrorReport = {
    platform: "web",
    kind: report.kind,
    message: cut(report.message, FRONTEND_ERROR_MESSAGE_MAX_LENGTH) ?? FRONTEND_ERROR_NO_MESSAGE,
    stack: cut(report.stack, FRONTEND_ERROR_STACK_MAX_LENGTH),
    screen: cut(window.location.pathname, FRONTEND_ERROR_SCREEN_MAX_LENGTH),
  };
  const token = storedToken();
  try {
    fetch(FRONTEND_ERRORS_PATH, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body),
      keepalive: true,
    }).catch(() => {});
  } catch {
    // fetch itself threw (no network stack); nothing to do.
  }
}

function stackOf(value: unknown): string | undefined {
  return value instanceof Error ? value.stack : undefined;
}

/** Reports the page's uncaught errors and unhandled promise rejections. */
export function installFrontendErrorReporting(): void {
  window.addEventListener("error", (event) => {
    reportFrontendError({ kind: "uncaught", message: event.message, stack: stackOf(event.error) });
  });
  window.addEventListener("unhandledrejection", (event) => {
    const reason: unknown = event.reason;
    const message = reason instanceof Error ? reason.message : String(reason);
    reportFrontendError({ kind: "unhandled_rejection", message, stack: stackOf(reason) });
  });
}
