/** `get_player_context` — the saved World Map player; with no saved zone, the answer shows a "Where are you?" picker. */
import { ASK_CARD } from "../../../data/ask/askCardKinds";
import { ASK_NOT_SET } from "../../../data/ask/askNotSet";
import { FACTION_NAME } from "../../../data/factionNames";
import { findClass } from "../../../data/classes";
import type { AskToolData } from "../../../types/ask/askToolData";
import type { AskToolOutcome } from "../../../types/ask/askToolOutcome";

export function playerContextTool(data: AskToolData): AskToolOutcome {
  const { player, world } = data;
  const zone = player.zoneId === null ? undefined : world.zoneById.get(player.zoneId);
  const result = {
    faction: FACTION_NAME[player.faction],
    class: findClass(player.classId)?.name ?? ASK_NOT_SET,
    level: player.level ?? ASK_NOT_SET,
    zone: zone?.name ?? ASK_NOT_SET,
  };
  return { content: JSON.stringify(result), isError: false, card: zone === undefined ? { kind: ASK_CARD.where } : null };
}
