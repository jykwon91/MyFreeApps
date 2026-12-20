import { LEVELS_ABOVE, LEVELS_BELOW, FARM_SORT, type FarmSort } from "../../gold/goldFarms";
import { GOLD_DATA_STATUS } from "./goldTips";

/** The Making gold page's words, which the website and the phone say the same. */
export const GOLD_COPY = {
  title: "Making gold",
  priceNote:
    "Farm spots and herbs are ranked by your faction's auction-house prices, on top of Classic's loot tables. Until prices load, farm spots show vendor prices. The \"Sell\" tips are advice, not prices.",
  levelLabel: "Your level",
  plan: { title: (band: string): string => `Your plan for ${band.toLowerCase()}`, more: (count: number, band: string): string => `${count} more for ${band.toLowerCase()}` },
  farm: {
    title: "Where to farm at your level",
    intro:
      "When you'd rather make gold than quest: go to the top spot, kill and loot everything, sell cloth, leather and greens at the auction house, and vendor the rest.",
    sortLabel: "Sort farm spots",
    skinning: "I have Skinning",
    needLevel: "Enter your level at the top of the page to see where to farm.",
    withoutPrices: "showing the farms at vendor prices only",
    method:
      "Ranked by gold an hour at today's auction prices: cloth and leather at the auction house (after its cut) when that beats a vendor, everything else at vendor price, at up to 60 kills an hour (fewer when the camp respawns slower than you kill). Casters and hunters often manage more, warriors and rogues less. Greens aren't counted. Forever's new zones aren't listed. Loot tables:",
    range: (level: number): string => `Mobs from level ${Math.max(1, level - LEVELS_BELOW)} to ${level + LEVELS_ABOVE}.`,
  },
  class: { title: "Your class", intro: "Every class has something it does better than the others.", label: "Class", all: "All classes" },
  gathering: {
    title: "Gathering professions",
    intro: "Gathering costs almost nothing to level and everything it gathers sells. Most players making gold take two.",
    pairsWith: (profession: string): string => `Pairs with ${profession}`,
  },
  herbs: {
    title: "Gold from herbs",
    withoutPrices: "showing the herbs without prices",
    loadError: "Couldn't load where herbs grow.",
    list: "Best herbs for gold",
    loading: "Loading the best herbs for gold",
    cheap: "Not worth the trip",
    alsoGrows: "Also grows in",
    otherPlaces: (herb: string): string => `Other places for ${herb}`,
    sharedHeading: "One trip picks several of them in:",
    spotsLabel: "Spawn points and zones:",
  },
  sell: {
    title: "Keep or vendor?",
    intro: "Keep means sell it to players at the auction house, or hold it until you can.",
    keep: "Keep",
    vendor: "Vendor",
    basics: "Auction house basics",
  },
  dont: { title: "Things not to do", done: (done: number, total: number): string => `${done} of ${total} done`, reset: "Reset" },
} as const;

export const GOLD_SORT_OPTIONS: readonly { id: FarmSort; label: string }[] = [
  { id: FARM_SORT.gold, label: "Most gold" },
  { id: FARM_SORT.cloth, label: "Most cloth" },
];

/** Where the "Things not to do" ticks are kept. */
export const GOLD_CHECKLIST_STORAGE_KEY = "mga.wowForever.gold.checklist.v1";

/** A gathering guide's link to the herb ranking: "Best herbs to sell for gold". */
export function goldLinkText(nodeLabel: string): string {
  return `Best ${nodeLabel.toLowerCase()}s to sell for gold`;
}

/** The page's line under its title: what it covers and when its tips were last checked. */
export function goldSubtitle(): string {
  return `${GOLD_DATA_STATUS.summary} · checked ${GOLD_DATA_STATUS.checkedOn}`;
}
