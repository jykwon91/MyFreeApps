import type { BoardFilters } from "./boardFilters";

/** Change the board's filters in the URL. `replace` stops a highlight from adding a history entry. */
export type UpdateBoardFilters = (patch: Partial<BoardFilters>, options?: { replace: boolean }) => void;
