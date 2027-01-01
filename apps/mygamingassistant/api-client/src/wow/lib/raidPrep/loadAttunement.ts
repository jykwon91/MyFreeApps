import { loadPreBisWorld } from "../../worldMap/loadPreBisWorld";
import { RAID_PREP_PROOF } from "../../data/raidPrep/raidPrepProofTags";
import { preBisQuestStep } from "../preBis/preBisQuestSteps";
import { loadQuestDetail } from "../quests/loadQuestDetail";
import type { PreBisQuestStep } from "../../types/preBis/preBisQuestStep";
import type { PlayerFaction } from "../../types/worldMap";
import type { RaidPrepAttunementStep } from "../../types/raidPrep/raidPrepAttunementStep";

type Details = ReadonlyMap<number, PreBisQuestStep>;

/** The details per step list and faction: reopening the stage doesn't read the files again. A failed load is forgotten so a retry runs it again. */
const loaded = new WeakMap<readonly RaidPrepAttunementStep[], Map<PlayerFaction, Promise<Details>>>();

async function attunementDetails(steps: readonly RaidPrepAttunementStep[], faction: PlayerFaction): Promise<Details> {
  const world = await loadPreBisWorld();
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

/** Who gives each attunement quest, what to do and where to turn it in, by quest id (Classic data). */
export function loadAttunement(steps: readonly RaidPrepAttunementStep[], faction: PlayerFaction): Promise<Details> {
  const forSteps = loaded.get(steps) ?? new Map<PlayerFaction, Promise<Details>>();
  loaded.set(steps, forSteps);
  const cached = forSteps.get(faction);
  if (cached) return cached;
  const made = attunementDetails(steps, faction);
  forSteps.set(faction, made);
  made.catch(() => forSteps.delete(faction));
  return made;
}
