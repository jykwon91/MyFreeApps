/** One line of a tree's arrows, in the tree's own pixels. */
export interface TreeArrowLine {
  key: string;
  /** The line, as SVG `points`. */
  line: string;
  /** The arrowhead, as SVG `points`; null for a line with none. */
  head: string | null;
  /** Its requirement is met. */
  isMet: boolean;
  /** Drawn dashed: a link to something not in the game yet. */
  isDashed?: boolean;
}
