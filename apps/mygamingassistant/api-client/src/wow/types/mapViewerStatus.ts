import type { MAP_VIEWER_STATUS } from "../data/worldMap/mapViewer";

export type MapViewerStatus = (typeof MAP_VIEWER_STATUS)[keyof typeof MAP_VIEWER_STATUS];
