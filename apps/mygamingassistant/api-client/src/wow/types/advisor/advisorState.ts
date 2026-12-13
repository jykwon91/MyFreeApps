import type { Advice } from "./advice";
import type { AdvisorFreshness } from "./advisorFreshness";

export type AdvisorState =
  | { status: "no-character" }
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; advice: Advice; freshness: AdvisorFreshness };
