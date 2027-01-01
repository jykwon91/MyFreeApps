import { MAP_LAYER_GROUPS } from "@mygamingassistant/api-client/wow/data/worldMap/layerCatalog";

/**
 * The layer groups the phone offers. Herbs, ore and rares come from files of their own that the phone's map doesn't
 * load yet, so their groups are left out; the website's other groups, in its order.
 */
export const PHONE_MAP_LAYER_GROUPS = MAP_LAYER_GROUPS.filter((group) => group.id !== "gathering" && group.id !== "rares");

/** The herb, ore and rare files the phone doesn't load: their layers are left out, not shown as loading. */
export const PHONE_UNLOADED_LAYER_FILES = { gathering: null, rares: null } as const;
