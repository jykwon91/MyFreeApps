import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import {
  BOTH_SIDES_LABEL,
  DEFAULT_SIDE_A_LABEL,
  DEFAULT_SIDE_B_LABEL,
  UTILITY_DISPLAY,
} from "../constants/gameBoard";
import type { MapBoardFilters } from "../types/MapBoardFilters";
import type { UtilityOption } from "../types/UtilityOption";

type SideLabels = Partial<Pick<Game, "side_a_label" | "side_b_label">>;

/** The game's own name for a side, such as Valorant's "Atk", or T and CT where it has none. */
export function sideLabel(side: Lineup["side"], labels?: SideLabels | null): string {
  if (side === "side_a") return labels?.side_a_label ?? DEFAULT_SIDE_A_LABEL;
  if (side === "side_b") return labels?.side_b_label ?? DEFAULT_SIDE_B_LABEL;
  return BOTH_SIDES_LABEL;
}

/** A Valorant ability keeps the server's name; a grenade gets the short name the website's chips use. */
export function utilityLabel(lineup: Pick<Lineup, "utility_type">): string {
  const utility = lineup.utility_type;
  if (!utility) return "Utility";
  if (utility.agent) return utility.name;
  return UTILITY_DISPLAY[utility.slug]?.label ?? utility.name;
}

/** "Target from Stand": where the utility lands, and where to throw it from. */
export function lineupHeading(lineup: Pick<Lineup, "target_zone" | "stand_zone">): string {
  const target = lineup.target_zone?.name ?? "Unknown";
  return lineup.stand_zone ? `${target} from ${lineup.stand_zone.name}` : target;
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

/** Why a map shows no lineups: the filters if some are on, or just that it has none yet. */
export function noLineupsMessage(
  mapName: string,
  filters: MapBoardFilters,
  utilities: readonly UtilityOption[],
  labels?: SideLabels | null,
  zoneName?: string | null,
): string {
  const sideText = filters.side === "any" ? null : sideLabel(filters.side, labels);
  const utilityText = utilities.filter((option) => filters.utilities.includes(option.value)).map((option) => option.label).join(", ");
  if (!sideText && !utilityText && !zoneName) return filters.agent ? "No lineups match these filters." : `No lineups on ${mapName} yet.`;
  const what = [utilityText, sideText].filter(Boolean).join(" ");
  return `No ${what ? `${what} ` : ""}lineups${zoneName ? ` in ${zoneName}` : " on this map"}.`;
}
