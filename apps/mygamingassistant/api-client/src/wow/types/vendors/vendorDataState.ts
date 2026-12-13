import type { VendorData } from "./vendorData";
import type { GearData } from "../gearData";
import type { ClientItemList } from "../clientItemList";

export type VendorDataState =
  | { status: "loading" }
  | { status: "error"; retry: () => void; retrying: boolean }
  | { status: "ready"; vendors: VendorData; list: ClientItemList; gear: GearData };
