// Mirrors the 7-column table from useDocumentColumns:
// checkbox | status | file | type | source | uploaded | actions
export const DOCUMENT_SKELETON_COLUMN_WIDTHS = [
  "w-4", // checkbox
  "w-16", // status badge
  "w-40", // file name
  "w-14", // type
  "w-16", // source badge
  "w-28", // uploaded (relative date)
  "w-6", // delete action
] as const;

export const DOCUMENT_SKELETON_ROW_COUNT = 10;
