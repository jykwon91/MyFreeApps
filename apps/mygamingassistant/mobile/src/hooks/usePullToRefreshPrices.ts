import { useLoadFreshWowPricesMutation } from "@mygamingassistant/api-client/wow/api/wowPricesApi";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import { useRefresh, useToast } from "@platform/mobile";
import { PRICE_MESSAGES } from "../constants/wowPrices";

/** A priced list's pull-down: reads the house's prices again past the phone's cache, and says so when that fails. */
export function usePullToRefreshPrices(house: PriceHouse): ReturnType<typeof useRefresh> {
  const { showToast } = useToast();
  const [loadFresh] = useLoadFreshWowPricesMutation();
  return useRefresh(async () => {
    try {
      await loadFresh(house).unwrap();
    } catch {
      showToast(PRICE_MESSAGES.pullFailed, "error");
    }
  }, undefined);
}
