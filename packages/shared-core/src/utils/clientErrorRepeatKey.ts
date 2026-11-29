import type { ClientErrorReport } from "../types/clientError/client-error-report";

/** Two reports with the same key are the same failure. */
export function clientErrorRepeatKey(report: ClientErrorReport): string {
  return `${report.kind}|${report.error_code ?? ""}|${report.message}`;
}
