import { HERBS_SHOWN } from "../professions/gathering/gatheringConfig";
import type { HerbGoldEmptyReason } from "../../types/gold/herbGoldEmptyReason";
import type { HerbGoldSummary } from "../../types/gold/herbGoldSummary";
import type { HerbVerdictGroup } from "../../types/gold/herbVerdictGroup";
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

/** The sentences over the list: which herbs to look for and which to skip. Empty when there is nothing to say. */
export function herbGoldVerdictGroups({ look, skip }: HerbGoldSummary): HerbVerdictGroup[] {
  if (look.length === 0 && skip.length === 0) return [];
  if (look.length === 0) return [{ lead: "Nothing here sells for enough to be worth farming: ", herbs: skip, tail: " sell cheap." }];
  const lookFor = { lead: "Look for: ", herbs: look, tail: "." };
  return skip.length === 0 ? [lookFor] : [lookFor, { lead: "Skip: ", herbs: skip, tail: " (sell cheap)." }];
}

/** The groups as one line of text. Null when there is nothing to say. */
export function herbGoldVerdictLine(summary: HerbGoldSummary): string | null {
  const groups = herbGoldVerdictGroups(summary);
  return groups.length === 0 ? null : groups.map(({ lead, herbs, tail }) => `${lead}${herbs.join(", ")}${tail}`).join(" ");
}

/** One zone where one trip picks several worth-farming herbs. */
export function herbSharedZoneLine(zone: HerbSharedZone): string {
  return `${zone.zoneName}: ${zone.herbs.join(", ")}`;
}

/** What the "Not worth the trip" badge explains. */
export const HERB_CHEAP_REASON = "Sells cheap at the auction house next to the best herbs on this list.";
