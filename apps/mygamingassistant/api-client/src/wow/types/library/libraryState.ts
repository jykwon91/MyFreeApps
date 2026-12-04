import type { LIBRARY_STATUS } from "../../data/library/libraryConfig";
import type { LibraryData } from "./libraryData";

/** The library data's load state (its own lazy chunk). */
export type LibraryState =
  | { status: typeof LIBRARY_STATUS.idle }
  | { status: typeof LIBRARY_STATUS.loading }
  | { status: typeof LIBRARY_STATUS.ready; data: LibraryData }
  | { status: typeof LIBRARY_STATUS.error; retry: () => void };
