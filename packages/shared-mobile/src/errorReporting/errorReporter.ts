/**
 * Sends the phone's errors to the app's own server (POST /errors), signed in or not:
 * - uncaught errors, through React Native's global handler, which still runs afterwards;
 * - fatal ones are written to disk first, since the app ends with them, and sent on the next launch;
 * - unhandled promise rejections, through Hermes's rejection tracker;
 * - failures the app handles itself, through `reportClientError`.
 * Reporting never throws, never blocks the caller, and reports nothing about its own failures.
 */
import { EARLY_ERROR_REPORTS_MAX, ERROR_REPORTS_PER_LAUNCH_MAX, REPEATED_ERROR_WINDOW_MS } from "../constants/errorReporting";
import type { ClientErrorDetails } from "../types/ClientErrorDetails";
import type { ClientErrorInput } from "../types/ClientErrorInput";
import type { ClientErrorReport } from "../types/ClientErrorReport";
import type { ErrorReportingConfig } from "../types/ErrorReportingConfig";
import type { ErrorReporterGlobals } from "../types/ErrorReporterGlobals";
import type { ErrorReporterState } from "../types/ErrorReporterState";
import { buildClientErrorReport } from "./buildClientErrorReport";
import { keepErrorReports, takeKeptErrorReports } from "./pendingErrorReports";
import { sendClientErrorReport } from "./sendClientErrorReport";

const state: ErrorReporterState = { installed: false, config: null, previousHandler: null, screen: null, early: [], sentThisLaunch: 0, lastSeen: new Map(), busy: false };

function globals(): ErrorReporterGlobals {
  return globalThis as ErrorReporterGlobals;
}

function isRepeat(report: ClientErrorReport, now: number): boolean {
  const key = `${report.kind}|${report.error_code ?? ""}|${report.message}`;
  const last = state.lastSeen.get(key);
  state.lastSeen.set(key, now);
  return last !== undefined && now - last < REPEATED_ERROR_WINDOW_MS;
}

function send(report: ClientErrorReport): void {
  if (!state.config) {
    if (state.early.length < EARLY_ERROR_REPORTS_MAX) state.early.push(report);
    return;
  }
  if (state.sentThisLaunch >= ERROR_REPORTS_PER_LAUNCH_MAX) return;
  state.sentThisLaunch += 1;
  void sendClientErrorReport(state.config, report);
}

/** Makes the report and sends it, or keeps it on disk when the app is about to end. Never throws. */
function record(input: ClientErrorInput): void {
  if (state.busy) return;
  state.busy = true;
  try {
    const now = new Date();
    const report = buildClientErrorReport(input, state.screen, now);
    if (!report || isRepeat(report, now.getTime())) return;
    if (input.kind === "fatal") keepErrorReports([report]);
    else send(report);
  } catch {
    // A report that can't be made is dropped; the error itself still reaches the previous handler.
  } finally {
    state.busy = false;
  }
}

function handleGlobalError(error: unknown, isFatal?: boolean): void {
  record({ kind: isFatal ? "fatal" : "uncaught", error });
  state.previousHandler?.(error, isFatal);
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

/** Sends the kept reports of the last launch. A send that fails for want of a network is kept for the next. */
async function sendKeptReports(config: ErrorReportingConfig): Promise<void> {
  const kept = takeKeptErrorReports(new Date());
  const unsent: ClientErrorReport[] = [];
  for (const report of kept) {
    if ((await sendClientErrorReport(config, report)) === "failed") unsent.push(report);
  }
  keepErrorReports(unsent);
}

/**
 * Starts reporting. Call once, at startup, with the API base URL and the session's access token, before anything
 * that could fail. Calling it again only updates the config.
 */
export function installErrorReporting(config: ErrorReportingConfig): void {
  state.config = config;
  if (state.installed) return;
  state.installed = true;
  const errorUtils = globals().ErrorUtils;
  if (errorUtils) {
    state.previousHandler = errorUtils.getGlobalHandler();
    errorUtils.setGlobalHandler(handleGlobalError);
  }
  trackRejections();
  state.early.splice(0).forEach(send);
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

/** The screen a report says the error happened on. `useReportedScreen` keeps it current. */
export function setReportedScreen(screen: string | null): void {
  state.screen = screen;
}

/** Puts the previous global handler back and forgets everything. For tests. */
export function resetErrorReporting(): void {
  const errorUtils = globals().ErrorUtils;
  if (errorUtils && state.previousHandler) errorUtils.setGlobalHandler(state.previousHandler);
  Object.assign(state, { installed: false, config: null, previousHandler: null, screen: null, early: [], sentThisLaunch: 0, lastSeen: new Map(), busy: false });
}
