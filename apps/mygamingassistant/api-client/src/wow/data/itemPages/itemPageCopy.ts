import type { NoteSegment } from "../../types/shared/noteSegment";

/** The words an item's page and its tooltip block say, on the website and the phone. */
export const ITEM_PAGE_COPY = {
  loadError: "Couldn't load this item.",
  statsLabel: "Item stats",
  damageUnknown: "Damage isn't in the game files.",
  spellPowerUnknown: "Spell power isn't in the game files.",
  randomEnchantment: '<Random enchantment> — stats depend on its "of the …" name.',
  otherEffects: (count: number) => `+ ${count} other effect${count === 1 ? "" : "s"} (procs, Use:) not listed here`,
  itemLevel: (level: number) => `Item Level ${level}`,
  requiresLevel: (level: number) => `Requires Level ${level}`,
  vendorPrice: (price: string) => `Vendor price: ${price}`,
  howToGet: "How to get it",
  tooltipMissing: "No stats for this item in the Forever game files yet.",
  notFoundTitle: "Item not found",
  unseenSubtitle: "A Classic item",
  unseenMessage:
    "This item hasn't appeared in WoW Forever's game files yet. It may still be in the game — the server sends most items only when a player first sees one — so its stats and sources aren't known here.",
  unknownMessage: "There's no item with that link.",
  /** The website's version, which has a finder under it. */
  unknownMessageWithFinder: "There's no item with that link. Search for it by name below.",
  otherSubtitle: "Reputation reward",
  otherDescriptionLabel: "Item description",
  otherNoEffect: "The game files list no effect for this item.",
  otherSeeVendors: "See who sells it on Reputation rewards",
  otherBuild: (build: string) => `From the WoW Forever game files, build ${build}.`,
  factionLine: (factionName: string) => `${factionName} vendors and quests are listed first.`,
  changeFactionOnMap: "Change your faction on the World Map",
  changeFaction: "Change",
  changeFactionLabel: "Change faction",
  aboutTitle: "Where this comes from",
} as const;

/** The footnote's second paragraph: where each part of the page comes from. */
export function itemPageSourcesParagraph(clientBuild: string): string {
  return `Stats, bind, vendor price and recipes are read from the WoW Forever client (build ${clientBuild}). Vendors, quests, drops and drop chances are Classic data (cmangos classic-db). Sources in Forever's new zones aren't listed yet.`;
}

/** The phone's "Where this comes from" note: the footnote's second paragraph. */
export function itemPageNoteParagraphs(clientBuild: string): NoteSegment[][] {
  return [[itemPageSourcesParagraph(clientBuild)]];
}
