import { NO_SOURCE_LOOT_TAG, NO_SOURCE_VENDOR_TAG, withNote } from "../provenance/noSourceTags";
import { PROVENANCE } from "../../types/provenance/provenance";
import type { ProvenanceTag } from "../../types/provenance/provenanceTag";

/**
 * Where each kind of fact on the Pre-raid BiS page comes from. Quests are
 * checked one by one (lib/preBis/questProof); these kinds have one answer for
 * every row. Boss drops and vendors have no table in Forever's files
 * (`foreverTableCheck.json`); world drops, containers and the rest are Classic data that
 * nobody has checked against Forever's quest-line tables or Blizzard's API.
 */
const classicFact = (detail: string): ProvenanceTag & { detail: string } => ({ provenance: PROVENANCE.classic, detail });
const client = (detail: string): ProvenanceTag & { detail: string } => ({ provenance: PROVENANCE.client, detail });

export const PRE_BIS_PROOF = {
  bossDrop: withNote(NO_SOURCE_LOOT_TAG, "Which boss drops it and how often."),
  worldDrop: classicFact("Where it drops and how often, in Classic. World drops are not checked against Forever."),
  container: classicFact("What it is found in, in Classic. Containers are not checked against Forever."),
  vendor: withNote(NO_SOURCE_VENDOR_TAG, "Who sells it."),
  standing: client("The standing needed and the price."),
  recipe: client("The recipe, its materials and what it makes or does."),
  recipeSource: classicFact("Who teaches it, or where the recipe comes from, in Classic. Not checked against Forever."),
  questSteps: classicFact("Who gives each quest, where, the goals and the order of the chain, in Classic. Not checked against Forever."),
  instance: classicFact("Bosses, drop chances, keys and places, in Classic. Not checked against Forever."),
  route: classicFact("This place and the order to visit it in come from Classic positions, so check before you travel."),
  ritual: client("Forever's warlock spellbook."),
} as const satisfies Record<string, ProvenanceTag>;

export const PRE_BIS_QUEST_PROOF_DETAIL = {
  apiReward: "Blizzard's Game Data API for Forever lists this item as the quest's reward.",
  apiQuest: "Blizzard's Game Data API for Forever has this quest.",
  classicReward: "Neither our in-game captures nor Blizzard's API show this quest giving this item in Forever.",
  classicQuest: "Neither our in-game captures nor Blizzard's API have this quest in Forever.",
} as const;
