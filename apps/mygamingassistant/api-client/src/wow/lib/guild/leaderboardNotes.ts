import { formatCount } from "../character/formatCount";
import { ordinal } from "./ordinal";

/** Under a board: members who could be compared but gained nothing. */
export function noGainNote(count: number): string {
  return `${formatCount(count, "member", "members")} had no gain, so they're not ranked.`;
}

/** Under a gains board: members with no older lookup to count from. */
export function noBaselineNote(count: number): string {
  return `${formatCount(count, "member needs", "members need")} a second lookup on another day to show a gain.`;
}

/** Under a board: members with no number for it. */
export function missingNote(count: number): string {
  return `${formatCount(count, "member has", "members have")} no number for this yet, so they're not ranked.`;
}

/** A rank said aloud: "2nd place (tied)". */
export function placeLabel(rank: number, tied: boolean): string {
  return `${ordinal(rank)} place${tied ? " (tied)" : ""}`;
}
