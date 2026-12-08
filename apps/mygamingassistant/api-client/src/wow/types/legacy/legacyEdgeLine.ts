/** A link between two Legacy nodes as grid cells; dashed when it leads to a placeholder. */
export interface LegacyEdgeLine {
  from: { col: number; row: number };
  to: { col: number; row: number };
  dashed: boolean;
}
