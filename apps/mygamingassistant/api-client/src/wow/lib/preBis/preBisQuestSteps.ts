import { PRE_BIS_OBJECTIVE_DUNGEONS } from "../../data/preBis/preBisConfig";
import { npcFor } from "../npcs/npcSides";
import type { PlayerFaction } from "../../types/worldMap";
import type { QuestPageResult } from "../../types/quests/questPageResult";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PreBisSpot } from "../../types/preBis/preBisWay";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/** One quest as a step of a chain; `spotOf` places a named NPC on the World Map (quest givers are placed there). */
export function preBisQuestStep(
  quest: QuestPageResult,
  faction: PlayerFaction,
  spotOf: (name: string) => PreBisSpot | null,
  proof: ProvenanceTag,
): PreBisQuestStep {
  const giver = npcFor(quest.givers, faction);
  const ender = npcFor(quest.enders, faction);
  const objectives = quest.objectives.map((o) => (o.kind === "item" && PRE_BIS_OBJECTIVE_DUNGEONS.has(o.id) ? { ...o, insideDungeon: true } : o));
  const curated = quest.objectives.flatMap((o) => (o.kind === "item" ? (PRE_BIS_OBJECTIVE_DUNGEONS.get(o.id) ?? []) : []))[0];
  return {
    questId: quest.id,
    title: quest.title,
    proof,
    minLevel: quest.minLevel,
    giver: giver
      ? {
          name: giver.name,
          spot: giver.place
            ? { zoneId: giver.place.zoneId, zoneName: giver.place.zoneName, subzone: giver.place.subzone, x: giver.place.x, y: giver.place.y }
            : null,
          insideDungeon: giver.insideDungeon,
        }
      : null,
    objectives,
    turnIn: ender ? { name: ender.name, spot: spotOf(ender.name) } : null,
    instanceId: quest.objectiveInstanceId ?? curated ?? (giver?.insideDungeon ? quest.dungeonInstanceId : null),
  };
}
