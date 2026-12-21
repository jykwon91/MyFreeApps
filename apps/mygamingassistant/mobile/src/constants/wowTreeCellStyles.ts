import { darkColors, lightColors } from "@platform/mobile";
import type { TreeCellColors } from "../types/TreeCellColors";
import type { TreeCellState } from "../types/TreeCellState";
import { darkWowToneColors, lightWowToneColors } from "./wowToneColors";

/**
 * A cell's border, and the ring a press or a pick draws outside it. A press shows by that ring: the cell's picture covers its border,
 * and opacity would sink the rank counter's contrast.
 */
export const TREE_CELL_BORDER_PX = 2;
export const TREE_CELL_RING_PX = 3;
export const TREE_CELL_RING_OFFSET_PX = 2;
export const TREE_CELL_RADIUS_PX = 6;
/** The padlock on a closed cell, so it doesn't rest on the dashed border alone. */
export const TREE_CELL_LOCK_PX = 14;
export const TREE_CELL_COUNTER_OFFSET_PX = -8;
/** How far large text grows a rank badge: the grid's cells are a fixed size, and the bar says the picked rank at the full text size. */
export const TREE_CELL_COUNTER_MAX_SCALE = 1.5;

// Borders and arrows carry state, so each is held to 3:1 against the card by __tests__/wowColors.test.ts; the counter's text to 4.5:1.
const LIGHT_AMBER = "#b45309";
const DARK_AMBER = "#fbbf24";
const LIGHT_GREEN = "#15803d";
const DARK_GREEN = "#4ade80";

export const lightTreeCellColors: Readonly<Record<TreeCellState, TreeCellColors>> = {
  maxed: { border: LIGHT_AMBER, counter: LIGHT_AMBER },
  partial: { border: LIGHT_GREEN, counter: lightWowToneColors.success },
  open: { border: lightColors.inputBorder, counter: lightColors.foreground },
  locked: { border: lightColors.inputBorder, counter: lightColors.mutedForeground },
  placeholder: { border: lightColors.inputBorder, counter: lightColors.mutedForeground },
};

export const darkTreeCellColors: Readonly<Record<TreeCellState, TreeCellColors>> = {
  maxed: { border: DARK_AMBER, counter: DARK_AMBER },
  partial: { border: DARK_GREEN, counter: darkWowToneColors.success },
  open: { border: darkColors.inputBorder, counter: darkColors.foreground },
  locked: { border: darkColors.inputBorder, counter: darkColors.mutedForeground },
  placeholder: { border: darkColors.inputBorder, counter: darkColors.mutedForeground },
};

/** A prerequisite arrow once its talent has the ranks it needs, and before. */
export const lightTreeArrowColors = { met: LIGHT_GREEN, unmet: lightColors.inputBorder } as const;
export const darkTreeArrowColors = { met: DARK_GREEN, unmet: darkColors.inputBorder } as const;
export const TREE_ARROW_STROKE_PX = 3;
/** A dashed link (one to something not in the game yet): dash and gap, in px. */
export const TREE_ARROW_DASH = "6 6";
