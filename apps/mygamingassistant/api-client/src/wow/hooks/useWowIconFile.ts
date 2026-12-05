import { loadWowIconFile } from "../data/icons/loadWowIconFile";
import type { WowIconFile } from "../types/icons/wowIconFile";
import type { RetryableLoad } from "../types/shared/retryableLoad";
import { useRetryableLoad } from "./useRetryableLoad";

/** The icon map, loaded when the first screen that draws item or profession icons opens. */
export function useWowIconFile(): RetryableLoad<WowIconFile> {
  return useRetryableLoad(loadWowIconFile);
}
