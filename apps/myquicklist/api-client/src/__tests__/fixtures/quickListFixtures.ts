import type { Entry } from "../../types/entry/entry";
import type { QuickList } from "../../types/quick-list/quick-list";

export const UNSORTED: QuickList = {
  id: "list-unsorted",
  name: "Unsorted",
  kind: "plain",
  description: "",
  sort_order: 0,
  is_system: true,
  open_count: 0,
  created_at: "2026-12-27T10:00:00Z",
  updated_at: "2026-12-27T10:00:00Z",
};

export function listOf(overrides: Partial<QuickList>): QuickList {
  return { ...UNSORTED, is_system: false, ...overrides };
}

export const GROCERIES = listOf({ id: "list-groceries", name: "Groceries", kind: "checklist", sort_order: 5 });
export const WATCH = listOf({ id: "list-watch", name: "To watch and listen", kind: "consume", sort_order: 4 });
export const APPS = listOf({ id: "list-apps", name: "App ideas", sort_order: 2 });

export function entryOf(overrides: Partial<Entry> = {}): Entry {
  return {
    id: "entry-1",
    list_id: UNSORTED.id,
    text: "oat milk",
    client_id: "client-1",
    captured_at: "2026-12-27T10:00:00Z",
    category_status: "pending",
    confidence: null,
    category_error: null,
    suggested_list_id: null,
    done: false,
    consume_tag: null,
    created_at: "2026-12-27T10:00:00Z",
    updated_at: "2026-12-27T10:00:00Z",
    ...overrides,
  };
}
