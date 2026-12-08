/** Where each part of the dungeon pages comes from, and what isn't listed: the website's footnote and the phone's About row say the same. */
export const DUNGEON_FOOTNOTE = {
  summary: "Where this comes from",
  /** The recommended level, group size, bosses and flight paths are the client's; the build is the client's own. */
  paragraphs: (clientBuild: string): readonly string[] => [
    `The recommended level, the group size, the bosses in order and the flight paths are read from the WoW Forever client (build ${clientBuild}). The lowest level the door lets you in at, entrances, keys, what each boss drops and the drop chances are Classic data (cmangos classic-db), and only items the Forever client has are listed. Flight-path distances are straight lines, not the walk.`,
    "Forever's new dungeons come from the Forever client (its level, its bosses in the game's list order and the area the game puts it in) and their quests from Blizzard's Game Data API. Their doors, keys and loot aren't known yet.",
    "Raids aren't listed yet; recipes, reagents and quest items aren't in the drop lists.",
  ],
} as const;
