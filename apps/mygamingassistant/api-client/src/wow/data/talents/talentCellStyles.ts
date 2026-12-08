import type { TalentCellState } from "../../types/talents/talentCellState";

/**
 * The cell's ring per state. A closed cell is dashed, never dimmed: opacity dropped its rank counter below readable
 * contrast. Its icon alone goes grey (`TALENT_ICON_LOCKED`); the counter keeps its own colour.
 */
export const TALENT_CELL_RING: Readonly<Record<TalentCellState, string>> = {
  maxed: "border-amber-400",
  partial: "border-green-500",
  open: "border-border",
  locked: "border-dashed border-border",
};

export const TALENT_RANK_TEXT: Readonly<Record<TalentCellState, string>> = {
  maxed: "text-amber-500",
  partial: "text-green-600",
  open: "text-foreground",
  locked: "text-muted-foreground",
};

/** Prerequisite arrows: met (green) or not yet. */
export const TALENT_ARROW_MET = "fill-green-500 stroke-green-500";
export const TALENT_ARROW_UNMET = "fill-gray-400 stroke-gray-400 dark:fill-gray-500 dark:stroke-gray-500";

/** A closed cell's icon goes grey (the icon only: the rank counter stays readable). */
export const TALENT_ICON_LOCKED = "grayscale";
