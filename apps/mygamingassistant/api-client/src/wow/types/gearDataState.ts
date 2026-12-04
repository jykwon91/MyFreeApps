import type { ClientItemList } from "./clientItemList";
import type { GearData } from "./gearData";

/** The Best gear page's data: the item list plus the gear sources/facts. */
export type GearDataState =
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; list: ClientItemList; gear: GearData };
