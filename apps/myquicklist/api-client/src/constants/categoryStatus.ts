import type { CategoryStatus } from "../types/entry/category-status";

export const CATEGORY_STATUS = {
  PENDING: "pending",
  SORTED: "sorted",
  CORRECTED: "corrected",
  FAILED: "failed",
} as const satisfies Record<string, CategoryStatus>;
