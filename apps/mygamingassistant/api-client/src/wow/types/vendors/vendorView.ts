import type { VendorSection } from "./vendorSection";

export interface VendorView {
  sections: VendorSection[];
  /** Different items listed. */
  itemCount: number;
  vendorCount: number;
  /** Items your class could wear from a vendor that the page leaves out as too weak (or not an upgrade). */
  hiddenCount: number;
}
