import { configureWowPlatform, getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { PriceArchive } from "@mygamingassistant/api-client/wow/types/platform/priceArchive";
import type { PriceHouse } from "@mygamingassistant/api-client/wow/types/priceHouse";
import type { PriceListResponse } from "@mygamingassistant/api-client/wow/types/priceListResponse";
import type { PriceRefreshState } from "@mygamingassistant/api-client/wow/types/priceRefreshState";
import { renderRouter } from "expo-router/testing-library";
import { View } from "react-native";
import PriceRefreshButton from "../src/features/wow/prices/PriceRefreshButton";
import PriceStatusLine from "../src/features/wow/prices/PriceStatusLine";
import { APP_ROUTES } from "./renderApp";
import { EARLY } from "./wowPriceFixtures";

export const ALLIANCE: PriceHouse = { server: "pvp", faction: "alliance" };

/** Archives that keep answers in memory, so a test starts from exactly the saved sets it names. */
export function memoryArchive(saved: Partial<Record<PriceHouse["faction"], PriceListResponse>> = {}) {
  const kept = { ...saved };
  const archive: PriceArchive = {
    read: (house) => kept[house.faction] ?? null,
    save: (house, response) => {
      kept[house.faction] = response;
    },
  };
  return archive;
}

/** Runs the phone's WoW platform with `priceArchive` instead of the files; returns the way back. */
export function useArchive(priceArchive: PriceArchive): () => void {
  const original = getWowPlatform();
  configureWowPlatform({ ...original, priceArchive });
  return () => configureWowPlatform(original);
}

export function refreshState(patch: Partial<PriceRefreshState> = {}): PriceRefreshState {
  return { source_updated_at: EARLY, fetched_at: new Date(Date.parse(EARLY) + 30 * 60_000).toISOString(), refresh_available_at: null, refresh_failed_at: null, ...patch };
}

function PriceHarness() {
  return (
    <View>
      <PriceStatusLine withoutPrices="showing nothing without prices" />
      <PriceRefreshButton house={ALLIANCE} key="alliance" />
    </View>
  );
}

/** The phone's real layouts (toasts, store) around the price pieces, where the WoW menu would be. */
export function renderPrices() {
  return renderRouter({ ...APP_ROUTES, "(app)/wow-forever/index": PriceHarness }, { initialUrl: "/wow-forever" });
}
