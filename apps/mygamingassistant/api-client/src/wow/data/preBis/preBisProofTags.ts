import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/**
 * Where each kind of fact on the Pre-raid BiS page comes from. Quests are
 * checked one by one (lib/preBis/questProof); these kinds have one answer for
 * every row, because of what Forever publishes: its files and Blizzard's API
 * have items, recipes and quest rewards, but no loot tables, vendors, quest
 * givers, recipe sources or dungeon journal.
 */
const classic = (detail: string): ProvenanceTag & { detail: string } => ({ provenance: PROVENANCE.noSource, detail });
const client = (detail: string): ProvenanceTag & { detail: string } => ({ provenance: PROVENANCE.client, detail });

export const PRE_BIS_PROOF = {
  bossDrop: classic("Who drops it and how often. Forever publishes no loot tables."),
  worldDrop: classic("Where it drops and how often. Forever publishes no loot tables."),
  container: classic("What it is found in. Forever publishes no loot tables."),
  vendor: classic("Who sells it and where. Neither Forever's files nor Blizzard's API list vendors."),
  standing: client("The standing needed and the price."),
  recipe: client("The recipe, its materials and what it makes or does."),
  recipeSource: classic("Who teaches it, or where the recipe comes from. Forever's files and Blizzard's API don't say."),
  questSteps: classic("Who gives each quest, where, the goals and the order of the chain. Forever publishes none of these."),
  instance: classic("Bosses, drop chances, keys and places. Forever publishes none of these."),
  route: classic("This place and the order to visit it in come from Classic positions, so check before you travel."),
  ritual: client("Forever's warlock spellbook."),
} as const satisfies Record<string, ProvenanceTag>;

export const PRE_BIS_QUEST_PROOF_DETAIL = {
  apiReward: "Blizzard's Game Data API for Forever lists this item as the quest's reward.",
  apiQuest: "Blizzard's Game Data API for Forever has this quest.",
  classicReward: "Neither our in-game captures nor Blizzard's API show this quest giving this item in Forever.",
  classicQuest: "Neither our in-game captures nor Blizzard's API have this quest in Forever.",
} as const;
