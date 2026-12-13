/** `data/vendors/vendorItems.json` (Forever client). */
export interface VendorItemsFile {
  clientBuild: string;
  standings: string[];
  /** Item id -> [price in copper, reputation faction or "", standing index]. */
  items: Record<string, [number, string, number]>;
}
