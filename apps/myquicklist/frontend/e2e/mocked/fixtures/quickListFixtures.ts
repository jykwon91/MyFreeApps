/**
 * The starter lists as GET /lists returns them on first use
 * (apps/myquicklist/backend/app/core/starter_lists.py), and notes to seed.
 */
import { CATEGORY_STATUS } from "@myquicklist/api-client/constants/categoryStatus";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";

const SEEDED_AT = "2026-12-27T09:00:00Z";

function listOf(id: string, name: string, kind: QuickList["kind"], sortOrder: number, isSystem = false): QuickList {
  return {
    id,
    name,
    kind,
    description: "",
    sort_order: sortOrder,
    is_system: isSystem,
    open_count: 0,
    created_at: SEEDED_AT,
    updated_at: SEEDED_AT,
  };
}

export const UNSORTED = listOf("00000000-0000-0000-0000-0000000000a0", "Unsorted", "plain", 0, true);
export const CAMPING = listOf("00000000-0000-0000-0000-0000000000a1", "Car camping ideas", "plain", 1);
export const APP_IDEAS = listOf("00000000-0000-0000-0000-0000000000a2", "App ideas", "plain", 2);
export const SOFTWARE = listOf("00000000-0000-0000-0000-0000000000a3", "Software engineering solutions", "plain", 3);
export const WATCH = listOf("00000000-0000-0000-0000-0000000000a4", "To watch and listen", "consume", 4);
export const GROCERIES = listOf("00000000-0000-0000-0000-0000000000a5", "Groceries", "checklist", 5);

export const STARTER_LISTS: readonly QuickList[] = [UNSORTED, CAMPING, APP_IDEAS, SOFTWARE, WATCH, GROCERIES];

let seeded = 0;

/** A saved note: sorted onto `listId` unless the overrides say otherwise; each one a minute older than the last. */
export function entryOf(text: string, listId: string, overrides: Partial<Entry> = {}): Entry {
  seeded += 1;
  const id = `00000000-0000-0000-0001-${String(seeded).padStart(12, "0")}`;
  const capturedAt = new Date(Date.UTC(2026, 11, 27, 8, 0) - seeded * 60_000).toISOString();
  return {
    id,
    list_id: listId,
    text,
    // The device's own id for the note, never the server's (rows are keyed by it).
    client_id: `client-${seeded}`,
    captured_at: capturedAt,
    category_status: listId === UNSORTED.id ? CATEGORY_STATUS.FAILED : CATEGORY_STATUS.SORTED,
    confidence: null,
    category_error: null,
    suggested_list_id: null,
    done: false,
    consume_tag: null,
    created_at: capturedAt,
    updated_at: capturedAt,
    ...overrides,
  };
}
