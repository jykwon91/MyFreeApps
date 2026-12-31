import type { VisitWithDetails } from "./visit-with-details";

export interface VisitListPage {
  items: VisitWithDetails[];
  has_more: boolean;
  next_cursor: string | null;
}
