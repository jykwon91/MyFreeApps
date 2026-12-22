import type { GuideProfession } from "../../data/professions/professionPicker";
import type { GoldFarm } from "../../gold/goldFarms";
import type { PlayerSettings } from "../../hooks/usePlayerSettings";
import type { AskProfessionRoute } from "./askProfessionRoute";
import type { ClientItemList } from "../clientItemList";
import type { DungeonsData } from "../dungeons/dungeonsData";
import type { WowIconFile } from "../icons/wowIconFile";
import type { PriceHouse } from "../priceHouse";
import type { PriceListResponse } from "../priceListResponse";
import type { RaresData } from "../rares/raresData";
import type { ServerStatusResponse } from "../serverStatus/serverStatusResponse";
import type { WorldMapData } from "../worldMap";
import type { WowRegion } from "../wowRegion";
import type { WalkGraphs } from "../../worldMap/directions";
import type { Place } from "../../worldMap/places";

/**
 * What the tools run against: the World Map (loaded with the page), the rest
 * (loaded on first use), the live prices and server status (fetched when asked),
 * and the saved player and region.
 */
export interface AskToolData {
  world: WorldMapData;
  places: readonly Place[];
  loadItems: () => Promise<ClientItemList>;
  loadDungeons: () => Promise<DungeonsData>;
  /** Walk graphs for these continents; one that won't load is left out and its walks are straight lines. */
  loadWalkGraphs: (continents: readonly number[]) => Promise<WalkGraphs>;
  loadRares: () => Promise<RaresData>;
  loadGoldFarms: () => Promise<readonly GoldFarm[]>;
  /** The icon map, which a profession route's rows are drawn with. */
  loadIcons: () => Promise<WowIconFile>;
  loadProfessionRoute: (profession: GuideProfession) => Promise<AskProfessionRoute>;
  /** The live data: same endpoints and cache as the Auction house and Server status pages. */
  loadPrices: (house: PriceHouse) => Promise<PriceListResponse>;
  loadServerStatus: (region: WowRegion) => Promise<ServerStatusResponse>;
  player: PlayerSettings;
  /** The player's saved server status region. */
  region: WowRegion;
}
