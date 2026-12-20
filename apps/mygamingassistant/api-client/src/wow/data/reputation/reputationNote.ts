/** "Where this list comes from": the paragraphs, split where a source tag goes. */
export const REPUTATION_NOTE = {
  summary: "Where this list comes from",
  /** Then the Forever game files tag. */
  clientBefore:
    "Which items need a standing, which standing, their price and what a recipe teaches come from the WoW Forever game files",
  /** Then the No Forever source (vendor) tag. */
  vendorBefore: ". Who sells them has no table in those files",
  /** Then the Classic tag. */
  classicBefore: "; where they are and how to earn each reputation come from Classic data",
  classicAfter:
    ". Forever may have moved a vendor or changed a quest. Factions new in Forever have no Classic data, so those parts are marked as not known.",
  tags:
    "The tag says who a reward is for: your class (it can wear it and it has stats your class wants), one of your professions (its recipes, or items that need it), anyone (bags, potions, tabards, quest items), or not for you. Rewards only the other side can earn are left out.",
  prices: "Prices are the list price in the game files.",
} as const;
