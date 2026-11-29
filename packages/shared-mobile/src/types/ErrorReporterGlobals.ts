import type { ErrorReporterState } from "./ErrorReporterState";
import type { ErrorUtilsLike } from "./ErrorUtilsLike";
import type { HermesInternalLike } from "./HermesInternalLike";

/** The globals React Native and Hermes put on `globalThis` that the reporter uses. Either may be missing, as in Jest. */
export interface ErrorReporterGlobals {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesInternalLike;
  /**
   * The reporter's state. On `globalThis`, not in the module, so a Fast Refresh that runs the module again
   * finds the reporter installed and doesn't wrap the global handler a second time.
   */
  __platformErrorReporter?: ErrorReporterState;
}
