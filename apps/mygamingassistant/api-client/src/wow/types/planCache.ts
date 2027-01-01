import type { Directions } from "../worldMap/directions";

/** Routes already planned for one set of travel options, walk graphs and data, by their two ends. */
export type PlanCache = Map<string, Directions | null>;
