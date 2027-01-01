import { SHEET_DONE_LABEL } from "./sheet";

/** The words every screen's filters share. */
export const FILTER_MESSAGES = {
  filters: "Filters",
  clear: "Clear",
  done: SHEET_DONE_LABEL,
  removeFilter: "Remove filter",
  clearSearch: "Clear search",
  clearFilters: "Clear filters",
  clearSearchAndFilters: "Clear search and filters",
} as const;

export const FILTERS_ICON_SIZE = 18;

/** Trails an active-filter chip: tapping it removes the filter. */
export const REMOVE_GLYPH = "×";

/** A chip's width in a filter group's loading outline. */
export const FILTER_CHIP_SKELETON_WIDTH = 84;
