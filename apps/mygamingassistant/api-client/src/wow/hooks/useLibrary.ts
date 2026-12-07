import { loadLibrary } from "../lib/library/loadLibrary";
import type { LibraryState } from "../types/library/libraryState";
import { useRetryableLoad } from "./useRetryableLoad";

/** The library page's data, loaded on mount and asked for again in place if it fails. */
export function useLibrary(): LibraryState {
  return useRetryableLoad(loadLibrary);
}
