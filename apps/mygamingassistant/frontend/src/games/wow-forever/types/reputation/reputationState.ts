import type { REPUTATION_STATUS } from "@/games/wow-forever/data/reputation/reputationConfig";
import type { StatValues } from "@/games/wow-forever/data/statKeys";
import type { ClientItemList } from "@/games/wow-forever/types/clientItemList";
import type { ReputationData } from "@/games/wow-forever/types/reputation/reputationData";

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
