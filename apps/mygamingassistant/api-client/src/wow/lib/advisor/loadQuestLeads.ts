/** The quest lines behind the upgrade items: Blizzard's API for rewards and requirements, Classic data for the line. */
import { PRE_BIS_QUEST_PROOF_DETAIL } from "../../data/preBis/preBisProofTags";
import { PROVENANCE } from "../../types/provenance/provenance";
import { FACTION } from "../../types/worldMap";
import { loadItemPage } from "../itemPages/itemPageLoader";
import { loadQuestDetail } from "../quests/loadQuestDetail";
import { loadQuestSeen } from "../quests/loadQuestSeen";
import { itemWays } from "../preBis/itemWays";
import { preBisQuestStep } from "../preBis/preBisQuestSteps";
import { questProof } from "../preBis/questProof";
import { characterClassId } from "../character/characterClassId";
import { ITEM_PAGE_RESULT } from "../../types/itemPages/itemPageResultKind";
import type { ApiQuest } from "../../types/advisor/apiQuest";
import type { GearUpgrade } from "../../types/advisor/gearUpgrade";
import type { QuestLead } from "../../types/advisor/questLead";
import type { QuestLeadStep } from "../../types/advisor/questLeadStep";
import type { ForeverQuestSources } from "../../types/preBis/foreverQuestSources";
import type { ForeverQuestsFile } from "../../types/preBis/foreverQuestsFile";
import type { QuestSeenFile } from "../../types/quests/questSeenFile";
import type { PlaceSeeker } from "../../types/builds/placeSeeker";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/** A rewarding quest the Classic data doesn't have: only what the API says, with no giver or line. */
function apiStep(quest: ApiQuest): QuestLeadStep {
  return {
    questId: quest.id,
    title: quest.title,
    proof: { provenance: PROVENANCE.client, detail: PRE_BIS_QUEST_PROOF_DETAIL.apiQuest },
    minLevel: quest.minLevel ?? 0,
    giver: null,
    objectives: [],
    turnIn: null,
    instanceId: null,
    side: quest.faction === null ? FACTION.neutral : FACTION[quest.faction],
    sideUnknown: quest.faction === null,
    classes: quest.classes.flatMap((name) => characterClassId(name) ?? []),
  };
}

export async function loadQuestLeads(upgrades: readonly GearUpgrade[], seeker: PlaceSeeker, apiQuests: readonly ApiQuest[]): Promise<QuestLead[]> {
  const [seen, dungeonSeen, api] = await Promise.all([
    loadQuestSeen(),
    import("../../data/dungeons/dungeonQuestsSeen.json"),
    import("../../data/preBis/foreverQuests.json"),
  ]);
  const proofs: ForeverQuestSources = {
    seen: [seen, dungeonSeen.default as unknown as QuestSeenFile],
    api: api.default as unknown as ForeverQuestsFile,
  };
  const apiById = new Map(apiQuests.map((q) => [q.id, q]));
  const apiByItem = new Map<number, number[]>();
  for (const quest of apiQuests) {
    for (const id of [...quest.items, ...quest.choices]) apiByItem.set(id, [...(apiByItem.get(id) ?? []), quest.id]);
  }
  const step = async (questId: number): Promise<QuestLeadStep | null> => {
    const { quest } = await loadQuestDetail(questId);
    if (!quest) return null;
    return { ...preBisQuestStep(quest, seeker.faction, () => null, questProof(proofs, quest.id, null)), side: quest.side, sideUnknown: false, classes: quest.classes };
  };
  const line = async (questId: number): Promise<QuestLeadStep[]> => {
    const { quest } = await loadQuestDetail(questId);
    const fromApi = apiById.get(questId);
    if (!quest) return fromApi ? [apiStep(fromApi)] : [];
    const steps = await Promise.all([...quest.chain.map((s) => s.id), quest.id].map(step));
    return steps.filter((s): s is QuestLeadStep => s !== null);
  };
  const leads = await Promise.all(
    upgrades.map(async ({ item }) => {
      const result = await loadItemPage(item.id);
      const page = result.kind === ITEM_PAGE_RESULT.found ? result.page : null;
      const proofOf = new Map<number, ProvenanceTag>();
      // A Classic quest with no page is one the Forever client doesn't list.
      for (const way of itemWays(page?.sources ?? null, [], [], seeker, (quest) => questProof(proofs, quest, item.id))) {
        if (way.kind === "quest" && way.hasPage) proofOf.set(way.questId, way.reward);
      }
      for (const questId of apiByItem.get(item.id) ?? []) {
        proofOf.set(questId, { provenance: PROVENANCE.client, detail: PRE_BIS_QUEST_PROOF_DETAIL.apiReward });
      }
      return Promise.all(
        [...proofOf].map(async ([questId, proof]) => ({ itemId: item.id, proof, steps: await line(questId), api: apiById.get(questId) ?? null })),
      );
    }),
  );
  return leads.flat().filter((lead) => lead.steps.length > 0);
}
