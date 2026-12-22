import { MAP_LAYER_GROUPS } from "@mygamingassistant/api-client/wow/data/worldMap/layerCatalog";

/**
 * The layer groups the phone offers. Herbs, ore and rares come from files of their own that the phone's map doesn't
 * load yet, so their groups are left out; the website's other groups, in its order.
 */
export const PHONE_MAP_LAYER_GROUPS = MAP_LAYER_GROUPS.filter((group) => group.id !== "gathering" && group.id !== "rares");
