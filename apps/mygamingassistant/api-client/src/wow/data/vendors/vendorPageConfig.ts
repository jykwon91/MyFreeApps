import type { VerificationSummary } from "../../types/verification/verificationSummary";

/** The Vendors page's fixed values: paths, how much is shown and its words. */
export const VENDORS_PAGE_PATH = "/wow-forever/vendors";
/** `?all=1` lists every vendor item the class can use, not only the ones worth buying. */
export const VENDORS_ALL_PARAM = "all";

/** Items listed per slot in each section. */
export const VENDOR_PICKS_PER_SLOT = 3;
/** Without a character to compare with, an item under this share of the slot's best isn't worth a trip. */
export const VENDOR_WORTH_PCT = 50;
/** Vendors named on a card before "Show N more". */
export const VENDOR_NAMES_SHOWN = 3;

export const VENDOR_SECTION_TITLE = {
  gold: "Just gold",
  reputation: "Needs reputation",
} as const;

export const VENDOR_SECTION_IDS = ["gold", "reputation"] as const;

export const VENDOR_TEXT = {
  title: "Vendors",
  subtitle: "Gear you can buy that is worth having, for your class and level.",
  note: "Who sells what, and where, is Classic data and may differ in Forever. Prices and reputation requirements come from the Forever game files where they give one.",
  apiCheck: ({ checked, confirmed, apiBuild }: VerificationSummary) => {
    const source = `Blizzard's item API (build ${apiBuild})`;
    if (confirmed === checked) return `Checked: all ${checked} items' prices and reputation requirements match ${source}.`;
    return `Checked against ${source}: ${confirmed} of ${checked} items match; the rest come from the game files only.`;
  },
  loadError: "Couldn't load the vendor list.",
  level: "Your level",
  noPrice: "Price not in the game files",
  showAll: "Also show weaker items your class can use",
  compared: (name: string) => `Compared with what ${name} is wearing: only upgrades are listed.`,
  notCompared: "Ranked with our class weights. Choose your character on the Character page to list only upgrades over what you wear.",
  characterOtherClass: (name: string) => `${name} is another class, so nothing here is compared with their gear.`,
  none: "No vendor gear is worth buying here at this level. Try a higher level, or show weaker items.",
  noneAll: "No vendor in our data sells gear your class can use at this level.",
  classicAsk: (standing: string, faction: string) => `Classic asked ${standing} with ${faction}; the Forever files don't ask it`,
  quest: (title: string) => `Classic asked for the quest "${title}" first`,
  instance: (name: string) => `Inside ${name}`,
  bestThere: "The best we know of for this slot",
  pctOfBest: (pct: number, slot: string) => `${pct}% of the best pick for ${slot.toLowerCase()} at your level`,
} as const;
