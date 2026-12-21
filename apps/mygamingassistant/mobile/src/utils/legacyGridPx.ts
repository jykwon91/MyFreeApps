import { gridSpanPx } from "@mygamingassistant/api-client/wow/data/talents/talentGridLayout";
import type { GridPx } from "../types/GridPx";

/** A Legacy grid of `cols` by `rows` cells, in the talent grid's cell size and gap. */
export function legacyGridPx(cols: number, rows: number): GridPx {
  return { width: gridSpanPx(cols), height: gridSpanPx(rows) };
}
