import type { RetryableLoad } from "../shared/retryableLoad";
import type { LibraryData } from "./libraryData";

/** The library data's load state (its own lazy chunk). */
export type LibraryState = RetryableLoad<LibraryData>;
