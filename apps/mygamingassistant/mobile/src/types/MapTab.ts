import type { MAP_VIEW } from "../constants/wowMap";

/** The World Map screen's two tabs. */
export type MapTab = (typeof MAP_VIEW)[keyof typeof MAP_VIEW];
