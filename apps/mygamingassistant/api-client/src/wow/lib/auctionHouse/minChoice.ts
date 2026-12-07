import { MIN_CHOICE_ANY } from "../../data/auctionHouse/auctionFilterOptions";

/** The chip id a minimum choice has picked: "Any" when none, else the number as text. */
export function pickedChoice(minimum: number | null): string {
  return minimum === null ? MIN_CHOICE_ANY : String(minimum);
}

/** The minimum a pressed chip sets: "Any", or the chip already picked, goes back to none. */
export function choiceMinimum(chipId: string, minimum: number | null): number | null {
  return chipId === MIN_CHOICE_ANY || chipId === pickedChoice(minimum) ? null : Number(chipId);
}
