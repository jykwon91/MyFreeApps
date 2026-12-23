import { useEffect, useState } from "react";
import { invokeTauri } from "@/lib/tauri";
import { withParam } from "@/lib/searchParamChanges";
import type { CvMonitorResolution } from "@/types/desktop";

type SetSearchParams = (
  next: (prev: URLSearchParams) => URLSearchParams,
  options: { replace: boolean },
) => void;

/**
 * Reads the primary monitor's resolution once at mount (desktop only) and
 * preselects it in `?res=` when the URL has none.
 */
export function useDetectedResolution(
  inTauri: boolean,
  setSearchParams: SetSearchParams,
): CvMonitorResolution | null {
  const [detected, setDetected] = useState<CvMonitorResolution | null>(null);

  useEffect(() => {
    if (!inTauri) return;
    let left = false;
    void (async () => {
      try {
        const r = await invokeTauri<CvMonitorResolution>(
          "cv_get_primary_monitor_resolution",
        );
        // An answer that arrives after the page was left must not write to the next page's URL.
        if (left) return;
        setDetected(r);
        setSearchParams(
          (prev) => (prev.get("res") ? prev : withParam(prev, "res", `${r.width}x${r.height}`)),
          { replace: true },
        );
      } catch {
        // Pipeline not registered (Mac/Linux). Resolution dropdown still
        // has the fixed list; defaults work.
      }
    })();
    return () => {
      left = true;
    };
    // Once per mount: the setter reads the newest URL whenever it runs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inTauri]);

  return detected;
}
