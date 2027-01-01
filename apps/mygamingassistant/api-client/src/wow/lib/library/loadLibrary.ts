import { decodeLibrary } from "./decodeLibrary";
import type { LibraryDataFile } from "../../types/library/libraryDataFile";
import type { LibraryData } from "../../types/library/libraryData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The library page's data, loaded once in its own chunk (a failed load is tried again next time). */
export const loadLibrary = memoizeUntilFailure<LibraryData>(() =>
  import("../../data/library/library.json").then((file) =>
    decodeLibrary(file.default as unknown as LibraryDataFile),
  ),
);
