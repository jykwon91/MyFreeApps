import type { TalentCellState } from "../../types/talents/talentCellState";

/**
 * The cell's ring per state. A closed cell is dashed with a muted ring, never dimmed: opacity and grayscale
 * dropped its rank counter and icon below readable contrast, and the counter's number says the same as the ring.
 */
export const TALENT_CELL_RING: Readonly<Record<TalentCellState, string>> = {
  maxed: "border-amber-400",
  partial: "border-green-500",
  open: "border-border",
  locked: "border-dashed border-muted-foreground ring-1 ring-muted",
};

export const TALENT_RANK_TEXT: Readonly<Record<TalentCellState, string>> = {
  maxed: "text-amber-500",
  partial: "text-green-600",
  open: "text-foreground",
  locked: "text-foreground",
};

/** Prerequisite arrows: met (green) or not yet. */
export const TALENT_ARROW_MET = "fill-green-500 stroke-green-500";
export const TALENT_ARROW_UNMET = "fill-gray-400 stroke-gray-400 dark:fill-gray-500 dark:stroke-gray-500";
