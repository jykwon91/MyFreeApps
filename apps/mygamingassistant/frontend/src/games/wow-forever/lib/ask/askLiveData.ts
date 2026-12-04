/**
 * The live data Ask's tools fetch: the same RTK Query endpoints (and cache) the
 * Auction house and Server status pages use, called outside React.
 */
import { wowPricesApi } from "@/games/wow-forever/api/wowPricesApi";
import { wowServerStatusApi } from "@/games/wow-forever/api/wowServerStatusApi";
import type { PriceHouse } from "@/games/wow-forever/types/priceHouse";
import type { PriceListResponse } from "@/games/wow-forever/types/priceListResponse";
import type { ServerStatusResponse } from "@/games/wow-forever/types/serverStatus/serverStatusResponse";
import type { WowRegion } from "@/games/wow-forever/types/wowRegion";
import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";

/** The app store's dispatch: RTK Query's thunks read their own slice of whatever state it holds. */
type AskDispatch = ThunkDispatch<Parameters<ReturnType<typeof wowPricesApi.endpoints.getWowPrices.select>>[0], unknown, UnknownAction>;

export async function fetchAskPrices(dispatch: AskDispatch, house: PriceHouse): Promise<PriceListResponse> {
  const request = dispatch(wowPricesApi.endpoints.getWowPrices.initiate(house));
  try {
    return await request.unwrap();
  } finally {
    request.unsubscribe();
  }
}

export async function fetchAskServerStatus(dispatch: AskDispatch, region: WowRegion): Promise<ServerStatusResponse> {
  const request = dispatch(wowServerStatusApi.endpoints.getServerStatus.initiate(region));
  try {
    return await request.unwrap();
  } finally {
    request.unsubscribe();
  }
}
