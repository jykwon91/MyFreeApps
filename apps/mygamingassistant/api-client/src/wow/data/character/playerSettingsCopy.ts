/** The words for setting your faction, class and level where no Blizzard character does it. */
export const PLAYER_SETTINGS_COPY = {
  title: "Your faction, class and level",
  intro: "Pages that ask for these start from them.",
  faction: "Faction",
  classLabel: "Class",
  level: "Level (optional)",
  levelHint: (cap: number) => `1 to ${cap}. Leave it empty to not say.`,
  levelInvalid: (cap: number) => `Type a level from 1 to ${cap}`,
  classSet: (className: string) => `Class set to ${className}`,
  levelSet: (level: number | null) => (level === null ? "Level cleared" : `Level set to ${level}`),
} as const;
