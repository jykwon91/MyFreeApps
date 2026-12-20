import type { StatValues } from "../../data/statKeys";
import type { ClientItemList } from "../clientItemList";
import type { ReputationData } from "./reputationData";

/** What the reputation page reads once loaded. */
export interface ReputationLoaded {
  data: ReputationData;
  items: ClientItemList;
  equipStats: ReadonlyMap<number, StatValues>;
}
