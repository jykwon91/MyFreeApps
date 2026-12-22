import clsx from "clsx";
import type { MapPoi } from "@mygamingassistant/api-client/wow/types/worldMap";
import { instanceLevelLine } from "@mygamingassistant/api-client/wow/worldMap/instanceLevelLine";
import { LEVEL_BAND_TEXT_CLASS } from "@mygamingassistant/api-client/wow/worldMap/levels";

interface InstanceLevelProps {
  poi: MapPoi;
  level: number | null;
}

/** "Level 17 (Forever) · opens at level 10 — your level", coloured for the player. */
export default function InstanceLevel({ poi, level }: InstanceLevelProps) {
  const line = instanceLevelLine(poi, level);
  if (poi.levelMin === undefined) {
    return <p className="text-sm text-muted-foreground">{line.text}</p>;
  }
  return <p className={clsx("text-sm", line.band && LEVEL_BAND_TEXT_CLASS[line.band])}>{line.text}</p>;
}
