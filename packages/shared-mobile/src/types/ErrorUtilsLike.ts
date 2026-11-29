import type { GlobalErrorHandler } from "./GlobalErrorHandler";

/** The part of React Native's `ErrorUtils` global the reporter uses. */
export interface ErrorUtilsLike {
  getGlobalHandler: () => GlobalErrorHandler;
  setGlobalHandler: (handler: GlobalErrorHandler) => void;
}
