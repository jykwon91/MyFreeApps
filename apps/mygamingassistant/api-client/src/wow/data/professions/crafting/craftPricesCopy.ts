/** The words of a crafting guide's "Prices" panel: material prices, the formulas you own and the gear you can enchant. */
export const CRAFT_PRICES_COPY = {
  title: "Prices",
  intro:
    "Each material is filled in from the auction house. One nobody sells yet is worked out from what it's made of, or from the other half of its essence pair. Type a price of your own only to change one, for example 0 for something you farm yourself.",
  moreMaterials: (count: number) => `More materials other recipes use (${count})`,
  useAuctionPrices: "Use auction prices for all",
  backToAuction: "Back to auction prices.",
  undo: "Undo",
  formulasTitle: "Recipes you've bought",
  formulasNote: "Tick the ones you've learned. The cheapest route can pick these, and the patterns the route already tells you to get.",
  formulaInRoute: "In this guide's route — counted as yours · ",
  slotsTitle: "Gear you can enchant",
  slotsNote: "Untick a slot you have nothing to put the enchant on — e.g. no shield.",
} as const;
