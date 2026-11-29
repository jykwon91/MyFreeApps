import type { ClientErrorReport } from "./ClientErrorReport";
import type { ErrorReportingConfig } from "./ErrorReportingConfig";
import type { GlobalErrorHandler } from "./GlobalErrorHandler";

/** What the error reporter keeps for the life of the app. */
export interface ErrorReporterState {
  installed: boolean;
  config: ErrorReportingConfig | null;
  previousHandler: GlobalErrorHandler | null;
  screen: string | null;
  /** Reports made before `installErrorReporting`, sent once it runs. */
  early: ClientErrorReport[];
  sentThisLaunch: number;
  lastSeen: Map<string, number>;
  /** True while the reporter itself is running, so an error it causes isn't reported again. */
  busy: boolean;
}
