import type { MapLayerId } from "../../data/worldMap/mapLayerIds";

/** Which layers are switched on, one entry per layer. */
export type MapLayerChoice = Readonly<Record<MapLayerId, boolean>>;
