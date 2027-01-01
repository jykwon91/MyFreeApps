import { decodeVendors } from "./decodeVendors";
import type { VendorItemsFile } from "../../types/vendors/vendorItemsFile";
import type { VendorSourcesFile } from "../../types/vendors/vendorSourcesFile";
import type { VendorData } from "../../types/vendors/vendorData";
import { memoizeUntilFailure } from "@platform/core/utils/memoizeUntilFailure";

/** The Vendors page's data, loaded once in its own chunks (a failed load is tried again next time). */
export const loadVendors = memoizeUntilFailure<VendorData>(() =>
  Promise.all([
    import("../../data/vendors/vendorItems.json"),
    import("../../data/vendors/classic/vendorSources.json"),
  ]).then(([items, sources]) =>
    decodeVendors(items.default as unknown as VendorItemsFile, sources.default as unknown as VendorSourcesFile),
  ),
);
