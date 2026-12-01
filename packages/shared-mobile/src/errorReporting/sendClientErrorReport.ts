import { CLIENT_ERRORS_PATH } from "@platform/core/constants/clientErrors";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import { ERROR_REPORT_SEND_TIMEOUT_MS } from "../constants/errorReporting";
import type { ErrorReportingConfig } from "../types/ErrorReportingConfig";
import type { ErrorReportSendOutcome } from "../types/ErrorReportSendOutcome";

const TOO_MANY_REQUESTS = 429;
const FIRST_SERVER_ERROR = 500;

function outcomeOf(status: number): ErrorReportSendOutcome {
  if (status < 300) return "sent";
  // A limit or a server fault passes; a report the server refused to read never will.
  return status === TOO_MANY_REQUESTS || status >= FIRST_SERVER_ERROR ? "failed" : "refused";
}

/**
 * Posts one report with plain fetch, not the app's API client: its interceptors refresh the session and
 * retry, and a failure there could be reported again. Never throws, and reports nothing about itself.
 */
export async function sendClientErrorReport(config: ErrorReportingConfig, report: ClientErrorReport): Promise<ErrorReportSendOutcome> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ERROR_REPORT_SEND_TIMEOUT_MS);
  try {
    const token = config.session?.tokenStore.get() ?? null;
    const response = await fetch(`${config.baseUrl}${CLIENT_ERRORS_PATH}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(report),
      signal: controller.signal,
    });
    return outcomeOf(response.status);
  } catch {
    return "failed";
  } finally {
    clearTimeout(timer);
  }
}
