import { decodeVendors } from "./decodeVendors";
import type { VendorData } from "../../types/vendors/vendorData";
import type { VendorItemsFile } from "../../types/vendors/vendorItemsFile";
import type { VendorSourcesFile } from "../../types/vendors/vendorSourcesFile";

let cached: Promise<VendorData> | null = null;

/** The Vendors page's data, loaded once in its own chunks (a failed load is tried again next time). */
export function loadVendors(): Promise<VendorData> {
  if (!cached) {
    cached = Promise.all([
      import("../../data/vendors/vendorItems.json"),
      import("../../data/vendors/classic/vendorSources.json"),
    ]).then(([items, sources]) =>
      decodeVendors(items.default as unknown as VendorItemsFile, sources.default as unknown as VendorSourcesFile),
    );
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
