import { PROVENANCE } from "../../types/provenance/provenance";
import type { NoteSegment } from "../../types/shared/noteSegment";
import { CLASSIC_TAG } from "../provenance/provenanceTags";

/** The words the Hunter pets pages show, on the website and the phone (see also `HUNTER_PETS_EMPTY`). */
export const HUNTER_PETS_COPY = {
  title: "Hunter pets",
  documentTitle: "Hunter pets · WoW Forever",
  subtitle: "Pet families and their modifiers, every pet ability rank and which beasts teach it, and the beasts you can tame.",
  loadError: "Couldn't load the hunter pets.",
  loading: "Loading hunter pets",
  newInForever: "New in Forever",
  familiesTitle: "Pet families",
  familiesIntro:
    "Pick a family to see only its abilities and beasts. Modifiers are the family's damage, armor and health compared with the base pet.",
  damage: "Damage",
  armor: "Armor",
  health: "Health",
  diet: (foods: readonly string[]) => (foods.length > 0 ? `Eats ${foods.join(", ").toLowerCase()}` : "No diet"),
  abilityCount: (count: number) => `${count} abilities`,
  abilitiesTitle: "Pet abilities",
  familyAbilitiesTitle: (family: string) => `${family} abilities`,
  abilitiesIntro: "Open an ability to see each rank, the pet level it is learned at and the beasts that teach it.",
  rankCount: (count: number) => (count === 1 ? "1 rank" : `${count} ranks`),
  learnedBy: (families: readonly string[]) => `Learned by: ${families.join(", ")}`,
  rank: (rank: number) => `Rank ${rank}`,
  learnedAt: (level: number) => `learned at pet level ${level}`,
  teachersOf: (rank: number) => `Beasts that teach rank ${rank}`,
  showFewer: "Show fewer",
  showAll: (count: number) => `Show all ${count}`,
  beastsTitle: "Tamable beasts",
  beastsIntro: "Every tamable beast with its level, zones and attack speed, and the ability ranks a hunter's pet learns from it.",
  searchLabel: "Search",
  searchPlaceholder: "Beast, zone or ability",
  familyLabel: "Family",
  everyFamily: "Every family",
  sortLabel: "Sort by",
  beastCount: (shown: number, total: number) => `${shown} of ${total} beasts`,
  showMore: (left: number) => `Show more (${left} left)`,
  level: (range: string) => `level ${range}`,
  attacksEvery: (speed: string) => `attacks every ${speed}`,
  teaches: "Teaches:",
  taughtRank: (ability: string, rank: number) => `${ability} (rank ${rank})`,
  noteTitle: "Where this guide comes from",
} as const;

/** The "Where this guide comes from" paragraphs; `seenCount` is null while the data loads. */
export function hunterPetsNoteParagraphs(seenCount: number | null): readonly (readonly NoteSegment[])[] {
  const soFar = seenCount === null ? "" : ` (${seenCount} so far)`;
  return [
    [
      "Families, their modifiers and the pet abilities with every rank are read from the Forever game files ",
      { provenance: PROVENANCE.client },
      ".",
    ],
    [
      "Every tamable Classic beast is listed with its level, zones and attack speed ",
      CLASSIC_TAG,
      ", and which ability ranks it teaches. Forever may have moved, renamed or removed a beast. Beasts our copy of the game has met are marked ",
      { provenance: PROVENANCE.seen },
      `${soFar}, including beasts new in Forever. Each one shows the day our client met it.`,
    ],
  ];
}
