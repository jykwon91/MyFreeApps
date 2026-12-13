import type { GearVendor } from "./gearVendor";
import type { VendorPick } from "./vendorPick";

/** The vendors that sell the same picks, and those picks. */
export interface VendorCard {
  key: string;
  vendors: GearVendor[];
  picks: VendorPick[];
}
