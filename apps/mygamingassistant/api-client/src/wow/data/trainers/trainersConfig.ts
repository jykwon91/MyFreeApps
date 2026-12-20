import type { WowClassId } from "../classes";
import type { GuideProfession } from "../professions/professionPicker";
import { SERVICE_KIND } from "../worldMap/serviceKinds";
import type { ClassExtraTrainer } from "../../types/trainers/classExtraTrainer";

/** The trainers page; a class or profession is `${TRAINERS_PATH}/<id>`. */
export const TRAINERS_PATH = "/wow-forever/trainers";

/** The page's query parameter that holds the selected trainer's NPC id. */
export const TRAINER_PARAM = "trainer";

/** The World Map zone kind of a capital city — its trainers are listed first. */
export const CITY_ZONE_KIND = "city";

/** A profession's tag in `classicServices.json` (the generator spells First Aid with an underscore). */
export const PROFESSION_SERVICE_TAG: Readonly<Record<GuideProfession, string>> = {
  alchemy: "alchemy",
  blacksmithing: "blacksmithing",
  enchanting: "enchanting",
  engineering: "engineering",
  leatherworking: "leatherworking",
  tailoring: "tailoring",
  herbalism: "herbalism",
  mining: "mining",
  skinning: "skinning",
  cooking: "cooking",
  firstaid: "first_aid",
  fishing: "fishing",
};

/** The words the Trainers page says, on the website and on the phone. */
export const TRAINERS_COPY = {
  unlocksHeading: "What you can learn at each level",
  demonsHeading: "What your demons learn at each level",
  whereHeading: "Where to train",
  ranksHeading: "Ranks: what each one needs and teaches",
  spellDetails: "Spell details and costs",
  spellsFailed: "Couldn't load the spells.",
  trainersFailed: "Couldn't load the trainers.",
  unlocksSource: (build: string): string =>
    `Learn levels are from the Forever game files (${build}). Talent ranks aren't listed — they come from talent points.`,
  demonsSource: (build: string): string =>
    `A demon knows its first ranks when summoned. Buy each later rank's Grimoire from a Demon trainer once you reach its level, summon that demon and use the Grimoire. Levels and Grimoires are from the Forever game files (${build}).`,
  guideLink: (label: string): string => `${label} guide: fastest route to 300`,
  ranksSource: "Skill numbers and levels are Classic's unless Forever has confirmed them.",
  anyTrainer: "Any trainer below.",
  level: "Level",
  next: "Next",
  showPassed: (from: number, to: number): string => `Show levels ${from}–${to} (below yours)`,
  hidePassed: "Hide the levels below yours",
  nothingLeft: "Nothing left to train at your level — you've unlocked everything.",
  trainersFor: (name: string): string => `${name} trainers`,
  noClassTrainers: (faction: string, name: string): string =>
    `Forever added ${faction} ${name} trainers that our trainer data (Classic) doesn't have yet. Look near your race's starting area and in your capital.`,
  noExtraTrainers: (name: string, faction: string): string => `No ${name.toLowerCase()} trainers for ${faction} in our trainer data (Classic).`,
  noProfessionTrainers: (label: string, faction: string): string => `No ${label} trainers for ${faction} in our trainer data (Classic).`,
} as const;

/** The tags under a spell rank on the level ladder. */
export const UNLOCK_TAGS = {
  knownOnSummon: "Knows it when summoned",
  grimoire: "Grimoire",
  quest: "Quest",
  book: "Book",
  classicLevel: "Classic level",
  racesOnly: (races: readonly string[]): string => `${races.join(", ")} only`,
} as const;

/** How a rank that isn't taught by every trainer says where it comes from; the NPC and the trip follow the sentence. */
export const RANK_ERRAND_COPY = {
  buy: "Buy",
  /** After the book's name: "(1 gold in the game files) from". */
  buyFrom: (price: string): string => `(${price}) from`,
  quest: (quest: string): string => `Do the quest ${quest}, from`,
  /** After the trainer's name. */
  dungeonWhere: (dungeon: string, detail: string): string => `, inside the ${dungeon} dungeon. ${detail}`,
  dungeon: (name: string, dungeon: string, detail: string): string => `${name}${RANK_ERRAND_COPY.dungeonWhere(dungeon, detail)}`,
} as const;

/** Copy for a profession rank's "what it teaches" list. */
export const RANK_RECIPES_COPY = {
  toggle: (rank: string, count: number) => `What ${rank} teaches · ${count} ${count === 1 ? "recipe" : "recipes"}`,
  /** After the toggle, with a character: how many of the rank's recipes they can learn, or that they know them all. */
  canLearn: (count: number) => ` · ${count} you can learn`,
  allKnown: " · all known",
  loading: (rank: string) => `What ${rank} teaches · loading…`,
  listLabel: (rank: string) => `Recipes ${rank} trainers teach`,
  error: "Couldn't load what the trainers teach.",
  /** At most this many of your faction's trainers teach a recipe → name them under it. */
  onlyFromMax: 2,
  onlyFrom: "Only from",
  onlyFromLabel: "Trainers who teach it",
  noTeacher: (faction: string) => `No ${faction} trainer teaches it in our data (Classic).`,
  /** Under a crafting profession's trainer list: the names open that trainer's own list. */
  trainerHint: "Select a trainer's name to see everything they teach.",
} as const;

/** The single-trainer panel's words. */
export const TRAINER_PANEL_COPY = {
  all: (count: number) => `All ${count} learnable now`,
  some: (count: number, of: number) => `${count} of ${of} learnable now`,
  none: "None learnable yet",
  allKnown: "You know all of these",
  yourSkill: "Your skill",
  noRecipes: "No recipe data for this trainer.",
  loading: "Loading recipes",
  error: "Couldn't load trainer recipes.",
  close: (name: string) => `Close ${name}'s recipes`,
  skill: (skill: number) => `Skill ${skill}`,
  /** A recipe only one specialization can learn: "Armorsmith only". The word carries the meaning, not a color. */
  specOnly: (spec: string) => `${spec} only`,
} as const;

/** The line saying whose character marks the recipes, and each row's status chip. */
export const MY_PROFESSION_COPY = {
  ready: (name: string, profession: string, skill: number, maxSkill: number) =>
    `Marked for ${name}: ${profession} ${skill}/${maxSkill}`,
  asOf: (when: string) => `From their last log out, ${when}.`,
  otherFaction: (name: string, theirs: string, page: string) =>
    `${name} is ${theirs}, so only recipes they know are marked — these are ${page} trainers.`,
  change: "Change character",
  none: "Pick your character to mark which recipes you know and can learn.",
  pick: "Pick character",
  notLearned: (name: string, profession: string) => `${name} hasn't learned ${profession}. These are what a new ${profession} learner can train.`,
  error: "Couldn't load your character.",
  loading: "Loading your character…",
  characterPath: "/wow-forever/character",
  known: "Known",
  canLearn: "Can learn",
  needs: (skill: number) => `Needs skill ${skill}`,
} as const;

/** Trainers a class visits besides its own class trainer. */
export const CLASS_EXTRA_TRAINERS: Readonly<Partial<Record<WowClassId, ClassExtraTrainer>>> = {
  hunter: { kind: SERVICE_KIND.petTrainer, name: "Pet" },
  warlock: { kind: SERVICE_KIND.demonTrainer, name: "Demon" },
};
