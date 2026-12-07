import { AUCTION_HOUSE_PARAM } from "@mygamingassistant/api-client/wow/data/auctionHouse/auctionHouseParams";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { useWowSearchParams } from "@mygamingassistant/api-client/wow/hooks/useWowSearchParams";
import { resolveAuctionHouse } from "@mygamingassistant/api-client/wow/prices/priceFaction";
import type { PriceFaction } from "@mygamingassistant/api-client/wow/types/priceFaction";
import { useCallback } from "react";

/**
 * Whose auction house the screen shows: `?house=` if the link has one, else the player's own faction. Picking one changes only
 * `?house=` (replaced, so Back is untouched): the website also saves it as the player's faction, which on a phone would
 * quietly change every other page.
 */
export function useAuctionHouse(): [PriceFaction, (next: PriceFaction) => void] {
  const [params, setParams] = useWowSearchParams();
  const [player] = usePlayerSettings();
  const house = resolveAuctionHouse(params.get(AUCTION_HOUSE_PARAM), player.faction);
  const choose = useCallback(
    (next: PriceFaction) =>
      setParams(
        (prev) => {
          prev.set(AUCTION_HOUSE_PARAM, next);
          return prev;
        },
        { replace: true },
      ),
    [setParams],
  );
  return [house, choose];
}
