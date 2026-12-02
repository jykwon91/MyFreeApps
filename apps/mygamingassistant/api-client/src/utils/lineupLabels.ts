import { BOTH_SIDES_LABEL, DEFAULT_SIDE_A_LABEL, DEFAULT_SIDE_B_LABEL, PACKAGE_BOTH_SIDES_LABEL } from "../constants/sideLabels";
import { NO_UTILITY_LABEL, UTILITY_LABELS } from "../constants/utilityLabels";
import type { Game, Lineup } from "../types/game";
import type { LabelledUtility } from "../types/labelledUtility";

type SideLabels = Partial<Pick<Game, "side_a_label" | "side_b_label">>;

/** The game's own name for a side, such as Valorant's "Atk", or T and CT where it has none. */
export function sideLabel(side: string | null | undefined, labels?: SideLabels | null): string {
  if (side === "side_a") return labels?.side_a_label ?? DEFAULT_SIDE_A_LABEL;
  if (side === "side_b") return labels?.side_b_label ?? DEFAULT_SIDE_B_LABEL;
  return BOTH_SIDES_LABEL;
}

/** A package's side as the game names it; a package for either side is "Both sides". */
export function packageSideLabel(side: string | null | undefined, labels?: SideLabels | null): string {
  return side === "any" ? PACKAGE_BOTH_SIDES_LABEL : sideLabel(side, labels);
}

/** A Valorant ability or a utility we have no short name for keeps the server's name; a grenade gets its short one. */
export function utilityLabel(utility: LabelledUtility | null | undefined): string {
  if (!utility) return NO_UTILITY_LABEL;
  if (utility.agent || utility.agent_slug) return utility.name;
  return UTILITY_LABELS[utility.slug]?.label ?? utility.name;
}

/**
 * The lineup's own title, but only when it says more than the zone names. Many ingested lineups inherit a
 * chapter title that just restates them.
 */
export function lineupExtraTitle(lineup: Pick<Lineup, "title" | "target_zone" | "stand_zone">): string | null {
  const lower = lineup.title.toLowerCase();
  if (!lower) return null;
  const zones = [lineup.target_zone?.name, lineup.stand_zone?.name];
  return zones.some((zone) => zone && lower.includes(zone.toLowerCase())) ? null : lineup.title;
}
