import type { GearVendor } from "./gearVendor";
import type { PvpHall } from "./pvpHall";
import type { VendorItem } from "./vendorItem";

export interface VendorData {
  items: ReadonlyMap<number, VendorItem>;
  vendors: ReadonlyMap<number, GearVendor>;
  halls: readonly PvpHall[];
}
