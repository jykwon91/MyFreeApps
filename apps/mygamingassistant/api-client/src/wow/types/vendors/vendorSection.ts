import type { VendorCard } from "./vendorCard";
import type { VendorSectionId } from "./vendorSectionId";

export interface VendorSection {
  id: VendorSectionId;
  cards: VendorCard[];
}
