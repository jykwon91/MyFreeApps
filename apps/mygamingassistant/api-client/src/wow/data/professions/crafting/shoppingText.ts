/** The shopping list's fixed words, shared by the website and the phone. */
export const SHOPPING_TEXT = {
  title: "Shopping list",
  intro: "Everything the route needs, so you can gather or buy it in one go.",
  scopeLegend: "Shopping list for",
  fromSkill: (skill: number) => `From skill ${skill}`,
  wholeRoute: "Whole route",
  copy: "Copy list",
  copyTitle: "Copy the shopping list",
  nothingLeft: "Nothing left to buy for this route.",
  past: (end: number) => `You're past the end of this route (${end}). See the last row for what to craft next.`,
  hint: "Open an item to see where to get it. Everything here is also on the auction house.",
  buyOrFarm: "Buy or farm",
  madeByOthers: "Made by other professions (buy at the auction house)",
  make: "Make on the way",
  smelt: "Smelt with Mining",
  buyNote: (note: string) => ` — buy these; ${note}`,
  total: (cost: string, rest: string) => `All of it at auction prices: ${cost}${rest}.`,
  footnote: (fromSkill: number | null, note?: string) => `Counts are averages for the route${fromSkill === null ? "" : ` from skill ${fromSkill}`} — bring a few spare.${note ? ` ${note}` : ""}`,
} as const;

/** Items listed in the closed list's line under the title. */
export const SHOPPING_SUMMARY_ITEMS = 3;
