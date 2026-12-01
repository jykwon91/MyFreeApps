/**
 * Sends the phone's errors to the app's own server (POST /errors), signed in or not:
 * - uncaught errors, through React Native's global handler, which still runs afterwards;
 * - fatal ones are written to disk first, since the app ends with them, and sent on the next launch;
 * - unhandled promise rejections, through Hermes's rejection tracker;
 * - failures the app handles itself, through `reportClientError`.
 * Reporting never throws, never blocks the caller, and reports nothing about its own failures.
 */
import { clientErrorRepeatKey } from "@platform/core/utils/clientErrorRepeatKey";
import { createClientErrorGate } from "@platform/core/utils/createClientErrorGate";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import {
  EARLY_ERROR_REPORTS_MAX,
  ERROR_REPORTS_PER_LAUNCH_MAX,
  PENDING_ERROR_REPORTS_SESSION_WAIT_MS,
} from "../constants/errorReporting";
import type { ClientErrorDetails } from "../types/ClientErrorDetails";
import type { ClientErrorInput } from "../types/ClientErrorInput";
import type { ErrorReportingConfig } from "../types/ErrorReportingConfig";
import type { ErrorReporterGlobals } from "../types/ErrorReporterGlobals";
import type { ErrorReporterState } from "../types/ErrorReporterState";
import { buildClientErrorReport } from "./buildClientErrorReport";
import { keepErrorReports, takeKeptErrorReports } from "./pendingErrorReports";
import { sendClientErrorReport } from "./sendClientErrorReport";
import { sessionSettled } from "./sessionSettled";

function globals(): ErrorReporterGlobals {
  return globalThis as ErrorReporterGlobals;
}

function freshState(): ErrorReporterState {
  return {
    installed: false,
    config: null,
    previousHandler: null,
    screen: null,
    early: [],
    gate: createClientErrorGate({ max: ERROR_REPORTS_PER_LAUNCH_MAX }),
    busy: false,
  };
}

function state(): ErrorReporterState {
  globals().__platformErrorReporter ??= freshState();
  return globals().__platformErrorReporter as ErrorReporterState;
}

function send(report: ClientErrorReport): void {
  const current = state();
  if (!current.config) {
    if (current.early.length < EARLY_ERROR_REPORTS_MAX) current.early.push(report);
    return;
  }
  if (!current.gate.take()) return;
  void sendClientErrorReport(current.config, report);
}

/** Makes the report and sends it, or keeps it on disk when the app is about to end. Never throws. */
function record(input: ClientErrorInput): void {
  const current = state();
  if (current.busy) return;
  // Past the launch's cap, nothing more is sent, so there's no report worth building. A fatal one is kept on disk.
  if (input.kind !== "fatal" && current.gate.full()) return;
  current.busy = true;
  try {
    const now = new Date();
    const report = buildClientErrorReport(input, current.screen, now);
    if (!report || current.gate.isRepeat(clientErrorRepeatKey(report), now.getTime())) return;
    if (input.kind === "fatal") keepErrorReports([report]);
    else send(report);
  } catch {
    // A report that can't be made is dropped; the error itself still reaches the previous handler.
  } finally {
    current.busy = false;
  }
}

function handleGlobalError(error: unknown, isFatal?: boolean): void {
  record({ kind: isFatal ? "fatal" : "uncaught", error });
  state().previousHandler?.(error, isFatal);
}

function handleUnhandledRejection(_id: number, rejection: unknown): void {
  // Replacing the tracker turns off React Native's development warning, so say it here instead.
  if (__DEV__) console.warn("Possible unhandled promise rejection", rejection);
  record({ kind: "unhandled_rejection", error: rejection });
}

function trackRejections(): void {
  const enable = globals().HermesInternal?.enablePromiseRejectionTracker;
  if (!enable) return;
  try {
    enable({ allRejections: true, onUnhandled: handleUnhandledRejection, onHandled: () => undefined });
  } catch {
    // An engine without the tracker still reports uncaught errors.
  }
}

/**
 * Sends the kept reports of the last launch, once the stored session (if the app has one) has been read so they
 * go with its token.
 * A send that fails for want of a network is kept for the next launch.
 */
async function sendKeptReports(config: ErrorReportingConfig): Promise<void> {
  if (config.session) await sessionSettled(config.session, PENDING_ERROR_REPORTS_SESSION_WAIT_MS);
  const kept = takeKeptErrorReports(new Date());
  const unsent: ClientErrorReport[] = [];
  for (const report of kept) {
    if ((await sendClientErrorReport(config, report)) === "failed") unsent.push(report);
  }
  keepErrorReports(unsent);
}

/**
 * Starts reporting. Call once, at startup, with the API base URL and the app's session (none in an app without
 * sign-in), before anything that could fail. Calling it again (as a Fast Refresh does) only updates the config.
 */
export function installErrorReporting(config: ErrorReportingConfig): void {
  const current = state();
  current.config = config;
  if (current.installed) return;
  current.installed = true;
  const errorUtils = globals().ErrorUtils;
  if (errorUtils) {
    current.previousHandler = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler(handleGlobalError);
  }
  trackRejections();
  current.early.splice(0).forEach(send);
  void sendKeptReports(config).catch(() => undefined);
}

/**
 * Reports a failure the app handled, such as a captcha error or storage that couldn't be written, and logs it
 * to the device log as before. Never throws.
 */
export function reportClientError(details: ClientErrorDetails): void {
  if (details.error === undefined) console.warn(details.description);
  else console.warn(details.description, details.error);
  record({ kind: "handled", ...details });
}

/** The screen a report says the error happened on, as a route pattern. `useReportedScreen` keeps it current. */
export function setReportedScreen(screen: string | null): void {
  state().screen = screen;
}

/** Puts the previous global handler back and forgets everything. For tests. */
export function resetErrorReporting(): void {
  const current = state();
  const errorUtils = globals().ErrorUtils;
  if (errorUtils && current.previousHandler) errorUtils.setGlobalHandler(current.previousHandler);
  globals().__platformErrorReporter = freshState();
}
