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

/** Why a map shows no lineups: the filters if some are on, or just that it has none yet. `filters.utilities` is what the board asks for (the loadout and the chips together), named once each from `utilities`, or by its slug where those don't list it. */
export function noLineupsMessage(
  mapName: string,
  filters: MapBoardFilters,
  utilities: readonly ChipOption[],
  labels?: SideLabels | null,
  zoneName?: string | null,
): string {
  const sideText = filters.side === "any" ? null : sideLabel(filters.side, labels);
  const utilityText = filters.utilities.map((slug) => utilities.find((option) => option.value === slug)?.label ?? slug).join(", ");
  if (!sideText && !utilityText && !zoneName) return filters.agent ? "No lineups match these filters." : `No lineups on ${mapName} yet.`;
  const what = [utilityText, sideText].filter(Boolean).join(" ");
  return `No ${what ? `${what} ` : ""}lineups${zoneName ? ` in ${zoneName}` : " on this map"}.`;
}
