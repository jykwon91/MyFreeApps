import type { ResistFights } from "../../../types/guild/sim/resistFights";

// 5 KB, read only when the Resistance fights view opens (code that only runs when the view opens: Metro bundles an `import()` inline), then shared.
let pending: Promise<ResistFights> | null = null;

/** The resistance fights file, loaded once. A failed load is forgotten so the next call tries again. */
export function loadResistFights(): Promise<ResistFights> {
  if (!pending) {
    pending = import("../../../data/guild/resistFights.json").then(
      (module) => module.default as ResistFights,
      (error: unknown) => {
        pending = null;
        throw error;
      },
    );
  }
  return pending;
}
