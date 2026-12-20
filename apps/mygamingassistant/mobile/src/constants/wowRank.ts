/** Trainers shown before "Show all". */
export const RANK_TRAINERS_SHOWN = 3;

/** How the Professions and Recipes screens word where a rank comes from; the NPC and the trip follow the sentence. */
export const RANK_COPY = {
  buy: (book: string, price: string) => `Buy ${book} (${price}) from`,
  quest: (quest: string) => `Do the quest ${quest}, from`,
  dungeon: (name: string, dungeon: string, detail: string) => `${name}, inside the ${dungeon} dungeon. ${detail}`,
  showAll: (count: number) => `Show all ${count} trainers`,
  showFewer: "Show fewer",
  trainersLabel: (label: string) => `${label} trainers`,
} as const;
