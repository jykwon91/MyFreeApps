import type { Visit } from "./visit";

export interface VisitListPage {
  items: Visit[];
  has_more: boolean;
  next_cursor: string | null;
}
