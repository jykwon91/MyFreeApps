import { GEAR_COPY } from "../gear/gearCopy";
import { RAIDS_OPEN_LABEL } from "../gear/gearPageConfig";

/** The words on the Playstyle builds page: the website's and the phone's. */
export const BUILDS_COPY = {
  title: "Playstyle builds",
  subtitle: "Pick how you want to play, such as the tankiest Warlock: talents, the best gear for every slot, and where to get each piece.",
  playstyleLabel: "Playstyle",
  statLabel: "Stat",
  armorOption: "Armor",
  giveUp: (tradeoff: string) => `What you give up: ${tradeoff}`,
  looksFor: (priority: readonly string[]) => `Looks for, most important first: ${priority.join(" → ")}.`,
  approximateTitle: "Approximate rankings.",
  approximateBody: `Forever hasn't published its stat values, so scores use Classic formulas and rules of thumb. Raid loot isn't listed (raids opened on ${RAIDS_OPEN_LABEL}), and set bonuses and most procs aren't counted.`,
  talentsHeading: "Talents",
  talentsLoadError: "Couldn't load the talents.",
  noTalentBuild: "We don't have a talent build for this yet.",
  guideLead: "For damage talents, see",
  guideChecked: (checked: string) => `(checked ${checked}).`,
  openCalculator: "Open the talent calculator",
  suggestionNote: "Our suggestion from Forever's talent text, not tested in game.",
  firstPoints: "First points",
  nextPoints: (level: number) => `Next points from level ${level}`,
  wholeBuild: "The whole build, in order",
  openInCalculator: "Open in the talent calculator",
  talentPointLevel: (level: number) => `Level ${level}:`,
  talentPoint: (name: string, rank: number, maxRank: number) => `${name} (${rank}/${maxRank})`,
  whereToGoHeading: "Where to go",
  whereToGoIntro:
    "For each slot, the best item we know a way to get (two rings and two trinkets), grouped by the most practical way. \"Where to get it\" under an item below shows every other way.",
  whereToGoLoadError: "Couldn't load where these items come from.",
  passedOver: (name: string, reason: string) => `${name} ranks higher, but ${reason}.`,
  gearBySlotHeading: "Gear by slot",
  suffixNote:
    "Items with random \"of the …\" suffixes aren't ranked, because their stats vary. Look for \"of the Bear\" or \"of the Whale\" ones on the auction house for extra Stamina.",
  enterLevel: "Enter your level to see the gear you can wear and where to get it.",
  itemsLoadError: GEAR_COPY.itemsLoadError,
  noItems: "No item you can wear has this yet. Try another stat or a higher level.",
  whereToGet: "Where to get it",
  hideWhereToGet: "Hide where to get it",
  givesSeparator: " · ",
  whereToGetLoadError: "Couldn't load where this comes from.",
} as const;
