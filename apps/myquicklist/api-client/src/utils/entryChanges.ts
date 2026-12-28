import { CATEGORY_STATUS } from "../constants/categoryStatus";
import { LIST_KIND } from "../constants/listKind";
import { UNSAVED_ID_PREFIX } from "../constants/unsavedEntry";
import type { Entry } from "../types/entry/entry";
import type { EntryCreateRequest } from "../types/entry/entry-create-request";
import type { EntryUpdateRequest } from "../types/entry/entry-update-request";
import type { ListEntriesArgs } from "../types/entry/list-entries-args";
import type { QuickList } from "../types/quick-list/quick-list";

function awaitingSort(entry: Entry): boolean {
  return entry.category_status === CATEGORY_STATUS.PENDING || entry.category_status === CATEGORY_STATUS.FAILED;
}

/**
 * The note as the server will return it after PATCH `changes`
 * (entry_service.update_entry): naming a list is the owner's decision, which
 * clears the categorizer's error and guess, and moving off a watch-and-listen
 * list drops the tag; a tag sent for a note on any other list is ignored.
 */
export function withChanges(entry: Entry, changes: EntryUpdateRequest, listsById: ReadonlyMap<string, QuickList>): Entry {
  const next: Entry = { ...entry };
  const decided = changes.list_id !== undefined && (changes.list_id !== entry.list_id || awaitingSort(entry));
  const target = listsById.get(decided && changes.list_id !== undefined ? changes.list_id : entry.list_id);
  const onConsumeList = target?.kind === LIST_KIND.CONSUME;
  if (changes.text !== undefined) next.text = changes.text;
  if (changes.done !== undefined) next.done = changes.done;
  if (decided && changes.list_id !== undefined) {
    next.list_id = changes.list_id;
    next.category_status = CATEGORY_STATUS.CORRECTED;
    next.category_error = null;
    next.suggested_list_id = null;
    if (!onConsumeList) next.consume_tag = null;
  }
  if (changes.consume_tag !== undefined && onConsumeList) next.consume_tag = changes.consume_tag;
  return next;
}

/** Whether a note belongs in the listing `args` describes (GET /entries' filters). */
export function entryMatches(entry: Entry, args: ListEntriesArgs): boolean {
  if (args.listId !== undefined && entry.list_id !== args.listId) return false;
  if (args.done !== undefined && entry.done !== args.done) return false;
  const q = args.q?.trim().toLowerCase();
  if (q && !entry.text.toLowerCase().includes(q)) return false;
  return true;
}

/**
 * Whether a changed note stays in a listing already on screen. Ticking a note
 * done (or not) leaves it where it is, ticked, until the listing next loads,
 * so it doesn't vanish from under the pointer or take keyboard focus with it.
 */
export function staysListed(entry: Entry, args: ListEntriesArgs): boolean {
  return entryMatches(entry, { ...args, done: undefined });
}

/** How each list's open (not done) count moves when `before` becomes `after`. */
export function openCountDeltas(before: Entry, after: Entry): Record<string, number> {
  const deltas: Record<string, number> = {};
  const add = (listId: string, delta: number) => {
    deltas[listId] = (deltas[listId] ?? 0) + delta;
  };
  if (!before.done) add(before.list_id, -1);
  if (!after.done) add(after.list_id, 1);
  return deltas;
}

/** A just-typed note as it will come back from POST /entries, shown (under an unsaved id) until it does. */
export function optimisticEntry(request: EntryCreateRequest, unsortedListId: string): Entry {
  return {
    id: `${UNSAVED_ID_PREFIX}${request.client_id}`,
    list_id: unsortedListId,
    text: request.text.trim(),
    client_id: request.client_id,
    captured_at: request.captured_at,
    category_status: CATEGORY_STATUS.PENDING,
    confidence: null,
    category_error: null,
    suggested_list_id: null,
    done: false,
    consume_tag: null,
    created_at: request.captured_at,
    updated_at: request.captured_at,
  };
}
