import { useCallback, useEffect, useMemo, useState } from "react";
import { PRICES_CACHE_SECONDS } from "../data/priceCache";
import { getWowPlatform } from "../lib/platform/wowPlatform";
import { LOAD_STATUS } from "../data/loadStatus";
import type { LoadStatus } from "../types/loadStatus";
import { useGetWowPricesQuery } from "../api/wowPricesApi";
import { DEFAULT_PRICE_SERVER } from "../data/priceServers";
import { usePlayerSettings } from "./usePlayerSettings";
import { mapPriceList } from "../prices/auctionPrices";
import { playerPriceFaction } from "../prices/priceFaction";
import type { AuctionPrices } from "../types/auctionPrices";
import type { PriceOrigin } from "../types/priceOrigin";
import type { PriceFaction } from "../types/priceFaction";
import type { PriceListResponse } from "../types/priceListResponse";
import type { PriceServer } from "../types/priceServer";

export interface AuctionPricesState {
  status: LoadStatus;
  /** Whose auction house these are (or will be, while loading): a server's house for one faction. */
  server: PriceServer;
  faction: PriceFaction;
  /** Null while loading or after an error, so every price reads as unknown. */
  prices: AuctionPrices | null;
  /** "saved" while the prices on screen are the set kept on the device, not Blizzard's answer just now. */
  origin: PriceOrigin;
  /** True when the last read failed (or a retry of it is still running) but prices are still on screen: they may be out of date. */
  refreshFailed: boolean;
  /** Reads again. Settles when the read does, so a button can show its own busy state from the press; the failure stays in `status`/`refreshFailed` until the read ends, so that button isn't unmounted by it. */
  retry: () => Promise<void>;
}

// Many rows on a page ask for prices at once. Map each response once, not once per row.
const mapped = new WeakMap<PriceListResponse, AuctionPrices>();

function mapOnce(response: PriceListResponse): AuctionPrices {
  const hit = mapped.get(response);
  if (hit) return hit;
  const prices = mapPriceList(response);
  mapped.set(response, prices);
  return prices;
}

/**
 * One US auction house's prices — the PvP server's house for the player's own
 * faction (the World Map's saved faction) unless a page asks for another.
 * Every caller of the same house shares one request and one cache. Nobody
 * types anything: the server keeps the prices up to date from Blizzard.
 */
export function useAuctionPrices(faction?: PriceFaction, server: PriceServer = DEFAULT_PRICE_SERVER): AuctionPricesState {
  const [player] = usePlayerSettings();
  const wanted = faction ?? playerPriceFaction(player.faction);
  // `refetchOnFocus` reads again on every return to the front (the phone's store sends the app's foreground, the
  // website its window focus), not only past `PRICES_CACHE_SECONDS`. The server answers with max-age=600 and an ETag, so
  // that is a cached 200 or a 304, not a download (~115 KB gzipped otherwise): the cost is JS parsing and RTK comparing rows.
  // `currentData`, not `data`: after a house switch `data` still holds the old house's prices.
  const { currentData: data, isError: queryFailed, refetch } = useGetWowPricesQuery(
    { server, faction: wanted },
    { refetchOnMountOrArgChange: PRICES_CACHE_SECONDS, refetchOnFocus: true },
  );
  const { priceArchive } = getWowPlatform();
  const saved = useMemo(() => (data ? null : priceArchive.read({ server, faction: wanted })), [data, priceArchive, server, wanted]);
  useEffect(() => {
    if (data && data.items.length > 0) priceArchive.save({ server, faction: wanted }, data);
  }, [data, priceArchive, server, wanted]);

  // RTK clears `isError` the moment a retry starts: hold the failure until the retry ends, so the retry's own button stays.
  const [retryPending, setRetryPending] = useState(false);
  const retry = useCallback(async () => {
    setRetryPending(true);
    try {
      await refetch();
    } finally {
      setRetryPending(false);
    }
  }, [refetch]);
  const isError = queryFailed || retryPending;
  const house = { server, faction: wanted };
  if (data) return { status: LOAD_STATUS.ready, ...house, prices: mapOnce(data), origin: "live", refreshFailed: isError, retry };
  if (saved) return { status: LOAD_STATUS.ready, ...house, prices: mapOnce(saved), origin: "saved", refreshFailed: isError, retry };
  if (isError) return { status: LOAD_STATUS.error, ...house, prices: null, origin: "live", refreshFailed: false, retry };
  return { status: LOAD_STATUS.loading, ...house, prices: null, origin: "live", refreshFailed: false, retry };
}
