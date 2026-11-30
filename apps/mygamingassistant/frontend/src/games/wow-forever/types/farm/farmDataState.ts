import type { LOAD_STATUS } from "@/games/wow-forever/data/loadStatus";
import type { FarmData } from "@/games/wow-forever/types/farm/farmData";

export type FarmDataState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void }
  | { status: typeof LOAD_STATUS.ready; data: FarmData };
