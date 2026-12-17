import { HERBS_SHOWN } from "../professions/gathering/gatheringConfig";
import type { HerbGoldEmptyReason } from "../../types/gold/herbGoldEmptyReason";

/** The Gold from herbs intro: by price once prices are in, by spawns until they load. */
export function herbGoldIntro(priced: boolean): string {
  const where = "with the subzone that has the most of each";
  return priced
    ? `Herbs you can pick at your skill, highest price first, ${where}. Shows the ${HERBS_SHOWN} that sell for the most; herbs nobody is selling may be cut.`
    : `Herbs you can pick at your skill, ${where}. Ranked by spawns until prices load.`;
}

/** The empty list's reason, naming the filter that hid every herb. */
export function herbGoldEmptyText(reason: HerbGoldEmptyReason, level: number | null): string {
  return reason === "level"
    ? `All zones for your herbs are above level ${level}. Raise "Your level" above to see them.`
    : "No herb you can pick has enough spawns on your side to be worth the trip.";
}

/** Black Lotus (a rare spawn, 300 to pick) is only worth a note once you're getting near it. */
export const BLACK_LOTUS_NOTE_MIN_SKILL = 225;
