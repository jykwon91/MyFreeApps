/** The words of a material's open panel, shared by the website and the phone. */
export const MAT_SOURCE_TEXT = {
  /** Disenchant isn't a recipe or in the spellbook: Forever keeps it in the Professions window (K). */
  disenchantHow:
    "Disenchant isn't in the Enchanting window or your spellbook: press K, drag Disenchant from the main tab to a bar, cast it, then click the green item in your bags.",
  youMake: "You make this yourself",
  alsoMake: "You can also make it yourself",
  materialsOnList: "Its materials are on the shopping list.",
  askMaker: (madeBy: string) => `Made by ${madeBy} — buy it at the auction house, or ask a player with ${madeBy} to make it.`,
  youMakeSummary: (professionLabel: string) => `You make this (${professionLabel})`,
} as const;
