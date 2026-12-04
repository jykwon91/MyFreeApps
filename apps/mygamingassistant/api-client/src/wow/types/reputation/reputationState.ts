import type { REPUTATION_STATUS } from "../../data/reputation/reputationConfig";
import type { StatValues } from "../../data/statKeys";
import type { ClientItemList } from "../clientItemList";
import type { ReputationData } from "./reputationData";

/** The reputation page's load state: its own data plus the item list and Equip-spell stats (for "good for your class"). */
export type ReputationState =
  | { status: typeof REPUTATION_STATUS.loading }
  | {
      status: typeof REPUTATION_STATUS.ready;
      data: ReputationData;
      items: ClientItemList;
      equipStats: ReadonlyMap<number, StatValues>;
    }
  | { status: typeof REPUTATION_STATUS.error; retry: () => void };
