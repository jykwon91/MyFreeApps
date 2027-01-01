import type { FindFiltersState } from "@mygamingassistant/api-client/wow/hooks/useFindFilters";
import type { MapLayersState } from "@mygamingassistant/api-client/wow/hooks/useMapLayers";
import type { MapSearchState } from "@mygamingassistant/api-client/wow/hooks/useMapSearch";
import type { TravelSettingsState } from "@mygamingassistant/api-client/wow/hooks/useTravelSettings";
import type { TripPlanner } from "@mygamingassistant/api-client/wow/hooks/useTripPlanner";
import type { PlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { MapView } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { MapFit } from "@mygamingassistant/api-client/wow/worldMap/mapLayers";
import type { Place } from "@mygamingassistant/api-client/wow/worldMap/places";
import type { WorldMapModel } from "@mygamingassistant/api-client/wow/worldMap/worldMapModel";
import type { MapLinkNote } from "./MapLinkNote";
import type { MapLinkPin } from "./MapLinkPin";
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
  /** The place `fit` zooms to when it's a pick: the map waits for its card to be measured, whenever the pick arrives. */
  fitPoiId: string | null;
  /** Opens the fit's map and looks there. */
  fitTo: (fit: MapFit) => void;
  /** Directions' map looks at a trip or a leg: opens its map without leaving the tab, then zooms. */
  fitDirectionsMap: (fit: MapFit) => void;
  /** Directions' map shows another map (a zone tapped, Up) and the tab stays as it was. */
  openDirectionsMap: (mapId: number) => void;
  /** The canvas has looked where `fit` said: that fit is used up. */
  clearFit: (applied: MapFit) => void;
  find: FindFiltersState;
  mapLayers: MapLayersState;
  mapSearch: MapSearchState;
  /** The trip (where to, from where) and its directions, in the address. */
  planner: TripPlanner;
  /** Which flight paths directions may use. */
  travel: TravelSettingsState;
  /** Opens directions to a place's card or row. */
  openDirections: (poiId: string) => void;
  /** What to say about the link's destination, if anything. */
  linkNote: MapLinkNote | null;
  /** Loads the NPC index again, after it failed. */
  retryLink: () => void;
  /** The spot a link points to, drawn as its own pin. */
  linkPin: MapLinkPin | null;
}
