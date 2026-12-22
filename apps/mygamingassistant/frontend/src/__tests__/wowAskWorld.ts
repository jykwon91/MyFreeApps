/** The real World Map data, decoded once for the "Ask" tool tests. */
import zonesJson from "@mygamingassistant/api-client/wow/data/worldMap/zones.json";
import travelJson from "@mygamingassistant/api-client/wow/data/worldMap/travel.json";
import servicesJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicServices.json";
import questsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicQuests.json";
import dungeonsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicDungeons.json";
import masksJson from "@mygamingassistant/api-client/wow/data/worldMap/mapMasks.json";
import areasJson from "@mygamingassistant/api-client/wow/data/worldMap/areas.json";
import interiorsJson from "@mygamingassistant/api-client/wow/data/worldMap/classic/classicInteriors.json";
import { DEFAULT_PLAYER_SETTINGS, type PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { WOW_ICONS } from "@mygamingassistant/api-client/wow/data/icons/wowIconData";
import { loadGoldFarms } from "@mygamingassistant/api-client/wow/gold/loadGoldFarms";
import { loadProfessionRoute } from "@mygamingassistant/api-client/wow/lib/ask/loadProfessionRoute";
import { loadDungeons } from "@mygamingassistant/api-client/wow/lib/dungeons/loadDungeons";
import { loadRares } from "@mygamingassistant/api-client/wow/lib/rares/loadRares";
import { decodeClientItems } from "@mygamingassistant/api-client/wow/lib/decodeClientItems";
import type { AskToolData } from "@mygamingassistant/api-client/wow/types/ask/askToolData";
import { decodeWorldMap } from "@mygamingassistant/api-client/wow/worldMap/decodeWorldMap";
import { buildPlaces } from "@mygamingassistant/api-client/wow/worldMap/places";
import { FIXTURE_FILE } from "./wowClientItemsFixture";

export const ASK_WORLD = decodeWorldMap({
  zones: zonesJson,
  travel: travelJson,
  services: servicesJson,
  quests: questsJson,
  dungeons: dungeonsJson,
  masks: masksJson,
  areas: areasJson,
  interiors: interiorsJson,
});
export const ASK_PLACES = buildPlaces(ASK_WORLD);

/** No test fetches live data unless it passes `loadPrices` / `loadServerStatus` itself. */
function noLiveData(): Promise<never> {
  return Promise.reject(new Error("no live data in this test"));
}

export function askToolData(player: Partial<PlayerSettings> = {}, overrides: Partial<AskToolData> = {}): AskToolData {
  return {
    world: ASK_WORLD,
    places: ASK_PLACES,
    loadItems: () => Promise.resolve(decodeClientItems(FIXTURE_FILE, [])),
    loadDungeons,
    loadWalkGraphs: () => Promise.resolve(new Map()),
    loadRares,
    loadGoldFarms,
    loadIcons: () => Promise.resolve(WOW_ICONS),
    loadProfessionRoute,
    loadPrices: noLiveData,
    loadServerStatus: noLiveData,
    player: { ...DEFAULT_PLAYER_SETTINGS, ...player },
    region: "us",
    ...overrides,
  };
}
