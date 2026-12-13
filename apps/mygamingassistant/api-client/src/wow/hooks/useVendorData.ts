import { useMemo } from "react";
import { loadVendors } from "../lib/vendors/loadVendors";
import type { VendorDataState } from "../types/vendors/vendorDataState";
import { useGearData } from "./useGearData";
import { useRetryableLoad } from "./useRetryableLoad";

/** The vendor list, the item list and the gear facts, loaded together. */
export function useVendorData(): VendorDataState {
  const gear = useGearData();
  const vendors = useRetryableLoad(loadVendors);
  return useMemo<VendorDataState>(() => {
    if (gear.status === "error") return gear;
    if (vendors.status === "error") return vendors;
    if (gear.status !== "ready" || vendors.status !== "ready") return { status: "loading" };
    return { status: "ready", vendors: vendors.data, list: gear.list, gear: gear.gear };
  }, [gear, vendors]);
}
