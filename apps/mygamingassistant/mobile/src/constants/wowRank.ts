/** Trainers shown before "Show all". */
export const RANK_TRAINERS_SHOWN = 3;

/** The test id of one trainer's line, where it is a trainer list or a route step. */
export const TRAINER_LINE_TEST_ID = "wow-trainer-npc";

/** How the Professions, Recipes and Trainers screens word a rank's trainers; the sentence for where a rank comes from is the website's too (api-client). */
export const RANK_COPY = {
  showAll: (count: number) => `Show all ${count} trainers`,
  showFewer: "Show fewer",
  trainersLabel: (label: string) => `${label} trainers`,
  /** A trainer's name opens what they teach. */
  selectHint: "Shows everything this trainer teaches",
  trainerLine: (name: string, where: string, x: string, y: string): string => `${name}, ${where}, ${x}, ${y}`,
} as const;
