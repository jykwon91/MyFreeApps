import { useEffect, useState } from "react";
import { LIBRARY_STATUS } from "../data/library/libraryConfig";
import { loadLibrary } from "../lib/library/loadLibrary";
import type { LibraryData } from "../types/library/libraryData";
import type { LibraryState } from "../types/library/libraryState";
import { reloadApp } from "../lib/platform/reloadApp";

/** The library page's data, loaded on mount. */
export function useLibrary(): LibraryState {
  const [data, setData] = useState<LibraryData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadLibrary().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: LIBRARY_STATUS.ready, data };
  if (failed) return { status: LIBRARY_STATUS.error, retry: reloadApp };
  return { status: LIBRARY_STATUS.loading };
}
