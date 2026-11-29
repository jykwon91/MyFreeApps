import type { ClientErrorGate } from "@platform/core/types/clientError/client-error-gate";
import type { ClientErrorReport } from "@platform/core/types/clientError/client-error-report";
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
  /** The launch's cap, and the errors seen lately. */
  gate: ClientErrorGate;
  /** True while the reporter itself is running, so an error it causes isn't reported again. */
  busy: boolean;
}
