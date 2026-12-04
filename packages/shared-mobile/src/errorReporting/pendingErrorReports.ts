import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
import { File, Paths } from "expo-file-system";
import { PENDING_ERROR_REPORT_MAX_AGE_MS, PENDING_ERROR_REPORTS_FILE, PENDING_ERROR_REPORTS_MAX } from "../constants/errorReporting";

function pendingFile(): File {
  return new File(Paths.cache, PENDING_ERROR_REPORTS_FILE);
}

function isReport(value: unknown): value is ClientErrorReport {
  if (typeof value !== "object" || value === null) return false;
  const report = value as Partial<ClientErrorReport>;
  return typeof report.platform === "string" && typeof report.kind === "string"
    && typeof report.message === "string" && typeof report.occurred_at === "string";
}

function readAll(): ClientErrorReport[] {
  try {
    const file = pendingFile();
    if (!file.exists) return [];
    const kept: unknown = JSON.parse(file.textSync());
    return Array.isArray(kept) ? kept.filter(isReport) : [];
  } catch {
    return [];
  }
}

/**
 * Keeps reports for the next launch. Synchronous, so a fatal error's report is on disk before the app ends;
 * keeps the newest when there are too many. Never throws: a report that can't be kept is lost.
 */
export function keepErrorReports(reports: ClientErrorReport[]): void {
  if (reports.length === 0) return;
  try {
    const file = pendingFile();
    file.writeSync(JSON.stringify([...readAll(), ...reports].slice(-PENDING_ERROR_REPORTS_MAX)));
  } catch {
    // Nowhere left to say so: the app may be ending.
  }
}

/** Takes the kept reports off disk, leaving out any too old to be worth sending. Never throws. */
export function takeKeptErrorReports(now: Date): ClientErrorReport[] {
  const kept = readAll();
  try {
    const file = pendingFile();
    if (file.exists) file.delete();
  } catch {
    // Left on disk, they're sent again next launch; the server keeps both.
  }
  return kept.filter((report) => now.getTime() - Date.parse(report.occurred_at) <= PENDING_ERROR_REPORT_MAX_AGE_MS);
}
