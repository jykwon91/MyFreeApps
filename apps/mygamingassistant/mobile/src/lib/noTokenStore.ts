import type { TokenStore } from "@platform/core/platform/types/TokenStore";

/**
 * The app has no sign-in, so there is never a token to keep. The platform insists on a store anyway:
 * reading says signed out, and keeping one throws as the contract asks, so a stray sign-in fails visibly
 * instead of reporting success and reading as signed out.
 */
export const noTokenStore: TokenStore = {
  get: () => null,
  set: () => {
    throw new Error("This app has no sign-in, so there is no token to keep.");
  },
  clear: () => undefined,
};
