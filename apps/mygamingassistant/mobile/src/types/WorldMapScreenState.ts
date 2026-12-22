import type { FindFiltersState } from "@mygamingassistant/api-client/wow/hooks/useFindFilters";
import type { MapLayersState } from "@mygamingassistant/api-client/wow/hooks/useMapLayers";
import type { MapSearchState } from "@mygamingassistant/api-client/wow/hooks/useMapSearch";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { MapView, WorldPoint } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import type { WorldMapModel } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import type { MapTab } from "./MapTab";

/** What the World Map screen shows and does (`useWorldMapScreen`). */
export interface WorldMapScreenState {
  /** The saved settings, with a link's `?faction=` over them. */
  settings: PlayerSettings;
  /** Saves a change; a faction picked by hand drops the link's. */
  changeSettings: (change: Partial<PlayerSettings>) => void;
  places: readonly Place[];
  /** Null until the player has said which zone they're in. */
  model: WorldMapModel | null;
  tab: MapTab;
  setTab: (tab: MapTab) => void;
  /** The map on screen. */
  map: MapView;
  /** Shows a map, on the Map tab. */
  openMap: (mapId: number) => void;
  selectedPoiId: string | null;
  /** Picks a place: the Map tab, its map, zoomed in on it, with its card. */
  select: (poiId: string) => void;
  clearSelection: () => void;
  showList: () => void;
  /** Where the map is to look next, once its map is on screen. */
  fit: MapFit | null;
  /** Opens the fit's map and looks there. */
  fitTo: (fit: MapFit) => void;
  clearFit: () => void;
  find: FindFiltersState;
  mapLayers: MapLayersState;
  mapSearch: MapSearchState;
  /** The link's destination isn't on the map. */
  linkMissing: boolean;
  /** The spot a link points to, drawn as its own pin. */
  linkPin: { world: WorldPoint; label: string } | null;
}
