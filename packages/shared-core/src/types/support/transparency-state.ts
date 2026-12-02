import type { TransparencyResult } from "./transparency-result";

/** The latest transparency result and the `baseUrl` it was requested from. */
export interface TransparencyState {
  baseUrl: string;
  result: TransparencyResult;
}
