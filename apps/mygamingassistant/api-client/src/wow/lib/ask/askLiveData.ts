/**
 * The live data Ask's tools fetch: the same RTK Query endpoints (and cache) the
 * Auction house and Server status pages use, called outside React.
 */
import { wowPricesApi } from "../../api/wowPricesApi";
import { wowServerStatusApi } from "../../api/wowServerStatusApi";
import type { PriceHouse } from "../../types/priceHouse";
import type { WowDispatch } from "../../types/platform/wowDispatch";
import type { PriceListResponse } from "../../types/priceListResponse";
import type { ServerStatusResponse } from "../../types/serverStatus/serverStatusResponse";
import type { WowRegion } from "../../types/wowRegion";

export async function fetchAskPrices(dispatch: WowDispatch, house: PriceHouse): Promise<PriceListResponse> {
  const request = dispatch(wowPricesApi.endpoints.getWowPrices.initiate(house));
  try {
    return await request.unwrap();
  } finally {
    request.unsubscribe();
  }
}

export async function fetchAskServerStatus(dispatch: WowDispatch, region: WowRegion): Promise<ServerStatusResponse> {
  const request = dispatch(wowServerStatusApi.endpoints.getServerStatus.initiate(region));
  try {
    return await request.unwrap();
  } finally {
    request.unsubscribe();
  }
}
