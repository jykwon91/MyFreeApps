import { useEffect, useState } from "react";
import type { CalibrationDirty } from "@/lib/calibration";

/** Debounced aria-live text naming the sections with unsaved edits. */
export function useDirtyLiveStatus(dirty: CalibrationDirty): string {
  const [liveStatus, setLiveStatus] = useState("");
  useEffect(() => {
    const handle = setTimeout(() => {
      const parts: string[] = [];
      if (dirty.region) parts.push("region edited");
      if (dirty.zones) parts.push("zones edited");
      if (dirty.dots) parts.push("dots edited");
      setLiveStatus(parts.length ? parts.join(", ") : "");
    }, 300);
    return () => clearTimeout(handle);
  }, [dirty]);
  return liveStatus;
}
