import type { ListKind } from "./list-kind";

/** One list as GET /lists returns it (app.schemas.quick_list.list_response). */
export interface QuickList {
  id: string;
  name: string;
  kind: ListKind;
  description: string;
  sort_order: number;
  /** True only for Unsorted, which every user has exactly one of. */
  is_system: boolean;
  /** How many of its notes aren't done. */
  open_count: number;
  created_at: string;
  updated_at: string;
}
