import type { ResistFights } from "../../../types/guild/sim/resistFights";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

// 5 KB, read only when the Resistance fights view opens (code that only runs when the view opens: Metro bundles an `import()` inline), then shared.
/** The resistance fights file, loaded once. A failed load is forgotten so the next call tries again. */
export const loadResistFights = memoizeUntilFailure<ResistFights>(() => import("../../../data/guild/resistFights.json").then((module) => module.default as ResistFights));
