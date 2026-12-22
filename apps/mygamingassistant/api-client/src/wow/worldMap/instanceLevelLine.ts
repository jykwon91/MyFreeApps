import type { MapPoi } from "../types/worldMap";
import { instanceBand, instanceLevelText, LEVEL_BAND_LABEL, type LevelBand } from "./levels";

/** A dungeon's level line and how it fits the player (null with no level, or none known). */
export interface InstanceLevelLine {
  text: string;
  band: LevelBand | null;
}

/** "Level 17 (Forever) in Forever · opens at level 10 — your level". */
export function instanceLevelLine(poi: MapPoi, level: number | null): InstanceLevelLine {
  if (poi.levelMin === undefined) return { text: "Level not known yet", band: null };
  const band = level === null ? null : instanceBand(poi, level);
  const locked = level !== null && level < (poi.requiredLevel ?? 0);
  let text = `${instanceLevelText(poi)} in Forever`;
  if (poi.requiredLevel) text += ` · opens at level ${poi.requiredLevel}`;
  if (locked) text += " — too low to enter yet";
  if (band && !locked) text += ` — ${LEVEL_BAND_LABEL[band]}`;
  return { text, band };
}
