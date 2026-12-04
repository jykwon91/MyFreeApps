import { useEffect, useState } from "react";
import { LEGACY_STATUS } from "../data/legacy/legacyConfig";
import { loadLegacy } from "../lib/legacy/loadLegacy";
import type { LegacyData } from "../types/legacy/legacyData";
import type { LegacyState } from "../types/legacy/legacyState";
import { reloadApp } from "../lib/platform/reloadApp";

/** The Legacy planner's data, loaded on mount. */
export function useLegacy(): LegacyState {
  const [data, setData] = useState<LegacyData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadLegacy().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: LEGACY_STATUS.ready, data };
  if (failed) return { status: LEGACY_STATUS.error, retry: reloadApp };
  return { status: LEGACY_STATUS.loading };
}
