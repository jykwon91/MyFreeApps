import { TALENT_CELL_PX, TALENT_GAP_PX } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";

/** A Legacy grid of `cols` by `rows` cells, in the talent grid's cell size and gap. */
export function legacyGridPx(cols: number, rows: number): { width: number; height: number } {
  const span = (count: number) => count * TALENT_CELL_PX + (count - 1) * TALENT_GAP_PX;
  return { width: span(cols), height: span(rows) };
}
