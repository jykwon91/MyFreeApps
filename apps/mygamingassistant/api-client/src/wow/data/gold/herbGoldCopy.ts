import { HERBS_SHOWN } from "../professions/gathering/gatheringConfig";
import type { HerbGoldEmptyReason } from "../../types/gold/herbGoldEmptyReason";
import type { HerbGoldSummary } from "../../types/gold/herbGoldSummary";
import type { HerbSharedZone } from "../../types/gold/herbSharedZone";

/** The Gold from herbs intro: by price once prices are in, by spawns until they load. */
export function herbGoldIntro(priced: boolean): string {
  const where = "with the subzone that has the most of each";
  return priced
    ? `Herbs you can pick at your skill, highest price first, ${where}. Shows the ${HERBS_SHOWN} that sell for the most; herbs nobody is selling may be cut. Herbs that sell cheap beside the best are marked not worth the trip; there are no gold-an-hour figures, because herb respawn times aren't known.`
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

/** The line over the list: which herbs to look for and which to skip. Null when there is nothing to say. */
export function herbGoldVerdictLine({ look, skip }: HerbGoldSummary): string | null {
  if (look.length === 0 && skip.length === 0) return null;
  if (look.length === 0) return `Nothing here sells for enough to be worth farming: ${skip.join(", ")} sell cheap.`;
  const lookFor = `Look for: ${look.join(", ")}.`;
  return skip.length === 0 ? lookFor : `${lookFor} Skip: ${skip.join(", ")} (sell cheap).`;
}

/** One zone where one trip picks several worth-farming herbs. */
export function herbSharedZoneLine(zone: HerbSharedZone): string {
  return `${zone.zoneName}: ${zone.herbs.join(", ")}`;
}

/** What the "Not worth the trip" badge explains. */
export const HERB_CHEAP_REASON = "Sells cheap at the auction house next to the best herbs on this list.";
