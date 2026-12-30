import { useLargeText } from "@platform/mobile";
import { MAP_COLUMNS } from "../constants/mapBoardLayout";

/** How many map cards fit across: two, but one at a large text size, where half a row is too narrow for a map's name without cutting it mid-word. */
export function useMapColumns(): number {
  return useLargeText() ? 1 : MAP_COLUMNS;
}
