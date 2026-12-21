/** How a spend cell (a talent, a Legacy node) looks: every rank taken, some, none but it can take one, not open yet, or a placeholder that takes no points. */
export type TreeCellState = "maxed" | "partial" | "open" | "locked" | "placeholder";
