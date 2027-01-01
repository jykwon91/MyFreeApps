import type { ReportStatus } from "./report-status";

/** One correction's report: its status and the action that sends it. */
export interface CorrectionReport {
  status: ReportStatus;
  report: () => void;
}
