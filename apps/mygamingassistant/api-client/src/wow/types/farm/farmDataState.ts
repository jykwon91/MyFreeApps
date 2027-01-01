import type { LOAD_STATUS } from "../../data/loadStatus";
import type { FarmData } from "./farmData";

export type FarmDataState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void; retrying: boolean }
  | { status: typeof LOAD_STATUS.ready; data: FarmData };
