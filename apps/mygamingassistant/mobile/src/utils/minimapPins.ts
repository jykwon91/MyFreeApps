import type { Lineup } from "@mygamingassistant/api-client/types/game";
import type { MinimapCluster } from "../types/MinimapCluster";
import type { MinimapPin } from "../types/MinimapPin";
import type { MinimapPinMode } from "../types/MinimapPinMode";
import { lineupExtraTitle, utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { lineupHeading } from "./lineupLabels";

/** A spot as 0..1 across and down the picture; null when the lineup has none for that end. */
function spot(x: number | null, y: number | null): { x: number; y: number } | null {
  return x == null || y == null ? null : { x, y };
}

/** The pins for some lineups: one per lineup at its stand or target spot, or both, as the website draws them. A lineup with no spot for an end has no pin there. */
export function buildPins(lineups: readonly Lineup[], mode: MinimapPinMode): MinimapPin[] {
  const pins: MinimapPin[] = [];
  for (const lineup of lineups) {
    const title = lineupHeading(lineup);
    const detail = [utilityLabel(lineup.utility_type), lineupExtraTitle(lineup)].filter(Boolean).join(" · ");
    const stand = spot(lineup.effective_stand_x, lineup.effective_stand_y);
    const target = spot(lineup.effective_target_x, lineup.effective_target_y);
    if (stand && mode !== "target") pins.push({ key: `${lineup.id}:stand`, lineupId: lineup.id, kind: "stand", ...stand, title, detail, isGuess: lineup.stand_anchor_x == null });
    if (target && mode !== "stand")
      pins.push({ key: `${lineup.id}:target`, lineupId: lineup.id, kind: "target", ...target, title, detail, isGuess: lineup.target_anchor_x == null });
  }
  return pins;
}

/** Pins closer than `gap` (0..1 of the picture) join one cluster, which sits at their average. */
export function clusterPins(pins: readonly MinimapPin[], gap: number): MinimapCluster[] {
  const clusters: MinimapCluster[] = [];
  for (const pin of pins) {
    const near = clusters.find((cluster) => Math.hypot(cluster.x - pin.x, cluster.y - pin.y) < gap);
    if (!near) {
      clusters.push({ x: pin.x, y: pin.y, pins: [pin] });
      continue;
    }
    near.pins.push(pin);
    near.x = (near.x * (near.pins.length - 1) + pin.x) / near.pins.length;
    near.y = (near.y * (near.pins.length - 1) + pin.y) / near.pins.length;
  }
  return clusters;
}

/** A cluster's lineups, each once: in "both" mode a lineup's stand and target pins can share a cluster. */
export function clusterLineups(pins: readonly MinimapPin[]): MinimapPin[] {
  const seen = new Set<string>();
  return pins.filter((pin) => {
    if (seen.has(pin.lineupId)) return false;
    seen.add(pin.lineupId);
    return true;
  });
}

/** Whether every pin in a cluster is at the same end, so its badge can wear that end's colour; null when the ends are mixed. */
export function clusterKind(pins: readonly MinimapPin[]): MinimapPin["kind"] | null {
  if (pins.every((pin) => pin.kind === "stand")) return "stand";
  if (pins.every((pin) => pin.kind === "target")) return "target";
  return null;
}
