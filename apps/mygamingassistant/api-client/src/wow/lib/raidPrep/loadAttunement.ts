import { loadWorldMap } from "../../worldMap/loadWorldMap";
import { RAID_PREP_PROOF } from "../../data/raidPrep/raidPrepProofTags";
import { preBisQuestStep } from "../preBis/preBisQuestSteps";
import { loadQuestDetail } from "../quests/loadQuestDetail";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PlayerFaction } from "../../types/worldMap";
import type { RaidPrepAttunementStep } from "../../types/raidPrep/raidPrepAttunementStep";

/** Who gives each attunement quest, what to do and where to turn it in, by quest id (Classic data). */
export async function loadAttunement(steps: readonly RaidPrepAttunementStep[], faction: PlayerFaction): Promise<ReadonlyMap<number, PreBisQuestStep>> {
  const world = await loadWorldMap();
  const spots = new Map(
    world.questGivers.map((poi) => [
      poi.name,
      { zoneId: poi.zone, zoneName: world.zoneById.get(poi.zone)?.name ?? "", subzone: poi.subzone, x: poi.x, y: poi.y },
    ]),
  );
  const found = await Promise.all(
    steps.map(async ({ questId, inApi }) => {
      const quest = questId === null ? null : (await loadQuestDetail(questId)).quest;
      return quest ? preBisQuestStep(quest, faction, (name) => spots.get(name) ?? null, inApi ? RAID_PREP_PROOF.apiQuest : RAID_PREP_PROOF.namedOnly) : null;
    }),
  );
  return new Map(found.flatMap((step) => (step ? [[step.questId, step] as const] : [])));
}
