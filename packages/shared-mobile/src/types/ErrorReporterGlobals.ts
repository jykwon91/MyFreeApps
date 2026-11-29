import type { ErrorUtilsLike } from "./ErrorUtilsLike";
import type { HermesInternalLike } from "./HermesInternalLike";

/** The globals React Native and Hermes put on `globalThis` that the reporter uses. Either may be missing, as in Jest. */
export interface ErrorReporterGlobals {
  ErrorUtils?: ErrorUtilsLike;
  HermesInternal?: HermesInternalLike;
}
