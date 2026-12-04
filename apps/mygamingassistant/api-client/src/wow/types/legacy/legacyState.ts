import type { LEGACY_STATUS } from "../../data/legacy/legacyConfig";
import type { LegacyData } from "./legacyData";

/** The Legacy data's load state (its own lazy chunk). */
export type LegacyState =
  | { status: typeof LEGACY_STATUS.loading }
  | { status: typeof LEGACY_STATUS.ready; data: LegacyData }
  | { status: typeof LEGACY_STATUS.error; retry: () => void };
