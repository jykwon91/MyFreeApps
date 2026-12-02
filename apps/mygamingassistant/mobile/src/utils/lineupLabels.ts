import { sideLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import type { Game, Lineup } from "@mygamingassistant/api-client/types/game";
import type { ChipOption } from "@mygamingassistant/api-client/types/chipOption";
import type { MapBoardFilters } from "../types/MapBoardFilters";

type SideLabels = Partial<Pick<Game, "side_a_label" | "side_b_label">>;

/** "Target from Stand": where the utility lands, and where to throw it from. */
export function lineupHeading(lineup: Pick<Lineup, "target_zone" | "stand_zone">): string {
  const target = lineup.target_zone?.name ?? "Unknown";
  return lineup.stand_zone ? `${target} from ${lineup.stand_zone.name}` : target;
}

/** Why a map shows no lineups: the filters if some are on, or just that it has none yet. */
export function noLineupsMessage(
  mapName: string,
  filters: MapBoardFilters,
  utilities: readonly ChipOption[],
  labels?: SideLabels | null,
  zoneName?: string | null,
): string {
  const sideText = filters.side === "any" ? null : sideLabel(filters.side, labels);
  const utilityText = utilities.filter((option) => filters.utilities.includes(option.value)).map((option) => option.label).join(", ");
  if (!sideText && !utilityText && !zoneName) return filters.agent ? "No lineups match these filters." : `No lineups on ${mapName} yet.`;
  const what = [utilityText, sideText].filter(Boolean).join(" ");
  return `No ${what ? `${what} ` : ""}lineups${zoneName ? ` in ${zoneName}` : " on this map"}.`;
}
