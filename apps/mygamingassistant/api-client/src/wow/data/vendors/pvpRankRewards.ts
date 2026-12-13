/**
 * What each Forever PvP rank unlocks for purchase, from Blizzard's "How PvP Progression in World of
 * Warcraft: Forever Works" (read 2026-12-13). Gear only: mounts, tabards, standards and potions are
 * left out. Blizzard has published no prices and no vendor names or places.
 */
export const PVP_REWARDS_SOURCE = {
  label: "Blizzard: How PvP Progression in WoW: Forever Works",
  url: "https://news.blizzard.com/en-us/article/24303316/pvp",
  checked: "2026-12-13",
} as const;

export const PVP_RANK_REWARDS: readonly { rank: number; reward: string }[] = [
  { rank: 2, reward: "PvP trinket" },
  { rank: 3, reward: "Cloaks" },
  { rank: 4, reward: "Necklace" },
  { rank: 8, reward: "Epic bracers or belt (upgrade token)" },
  { rank: 9, reward: "Epic boots (upgrade token)" },
  { rank: 10, reward: "Epic gloves (upgrade token)" },
  { rank: 12, reward: "Epic legs or shoulders (upgrade token)" },
  { rank: 13, reward: "Epic chest or helm (upgrade token)" },
  { rank: 14, reward: "Epic weapons" },
];

export const PVP_REWARDS_TEXT = {
  title: "PvP rank gear",
  intro: "Honor buys a blue set and an epic set. Rank, earned with Rank Points from battlegrounds and PvP quests, decides what you may buy.",
  unknown: "Which vendors sell it, where they stand and what it costs isn't published. Check the PvP tab of your Character pane in game.",
  halls: "Classic kept its rank quartermasters here:",
  rankLabel: (rank: number) => `Rank ${rank}`,
} as const;
