import type { REPUTATION_STATUS } from "../../data/reputation/reputationConfig";
import type { ReputationLoaded } from "./reputationLoaded";

/** The reputation page's load state: its own data plus the item list and Equip-spell stats (for "good for your class"). */
export type ReputationState =
  | { status: typeof REPUTATION_STATUS.loading }
  | ({ status: typeof REPUTATION_STATUS.ready } & ReputationLoaded)
  | { status: typeof REPUTATION_STATUS.error; retry: () => void; retrying: boolean };
