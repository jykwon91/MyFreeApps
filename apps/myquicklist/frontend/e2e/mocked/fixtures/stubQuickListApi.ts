/**
 * Stubs MyQuickList's capture API the way the backend answers it
 * (apps/myquicklist/backend/app/api/lists.py and entries.py), from state the
 * writes change:
 *
 *   GET    /lists                    every starter list with its open (not done) count
 *   GET    /entries                  newest capture first; list_id, done, q, limit, cursor
 *   POST   /entries                  201 a new pending note on Unsorted, 200 the same note for a client_id it has
 *   PATCH  /entries/{id}             a move is the owner's decision (corrected, guess dropped),
 *                                    leaving a watch-and-listen list drops the tag
 *   DELETE /entries/{id}             204
 *   POST   /entries/{id}/categorize  202 the note queued: pending, its failure and guess cleared
 *
 * Its categorizer files a pending note as `sort` says once the page has read
 * the notes `afterReads` more times, so polling is what makes a chip change.
 * A queued retry reads pending (as the server stores it) until then, on any
 * page and after a reload, never failed again before the result lands.
 */
import type { Page, Route } from "@playwright/test";
import { CATEGORY_STATUS } from "@myquicklist/api-client/constants/categoryStatus";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { EntryCreateRequest } from "@myquicklist/api-client/types/entry/entry-create-request";
import type { EntryListPage } from "@myquicklist/api-client/types/entry/entry-list-page";
import type { EntryUpdateRequest } from "@myquicklist/api-client/types/entry/entry-update-request";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { apiPath, pathUnderBase } from "@platform/ui/test-support/apiPath";
import { INTERNAL_SERVER_ERROR } from "@platform/ui/test-support/constants/internalServerError";
import { NOT_FOUND_BODY } from "@platform/ui/test-support/constants/notFoundBody";
import { json, plainText } from "@platform/ui/test-support/mockResponse";
import { recordWrite } from "@platform/ui/test-support/recordWrite";
import type { QuickListApiLog } from "../types/QuickListApiLog";
import type { QuickListApiOptions } from "../types/QuickListApiOptions";
import type { SortOutcome } from "../types/SortOutcome";
import { STARTER_LISTS, UNSORTED } from "./quickListFixtures";

const LISTS_PATH = /^\/lists$/;
const ENTRIES_PATH = /^\/entries$/;
const ENTRY_PATH = /^\/entries\/([^/]+)$/;
const CATEGORIZE_PATH = /^\/entries\/([^/]+)\/categorize$/;
const DEFAULT_PAGE_SIZE = 50;

function newestFirst(a: Entry, b: Entry): number {
  if (a.captured_at === b.captured_at) return b.id.localeCompare(a.id);
  return b.captured_at.localeCompare(a.captured_at);
}

function matches(entry: Entry, params: URLSearchParams): boolean {
  const listId = params.get("list_id");
  const done = params.get("done");
  const q = params.get("q")?.trim().toLowerCase();
  if (listId !== null && entry.list_id !== listId) return false;
  if (done !== null && String(entry.done) !== done) return false;
  if (q && !entry.text.toLowerCase().includes(q)) return false;
  return true;
}

function withOpenCount(list: QuickList, entries: readonly Entry[]): QuickList {
  return { ...list, open_count: entries.filter((entry) => entry.list_id === list.id && !entry.done).length };
}

function failed(route: Route): Promise<void> {
  return route.fulfill(plainText(INTERNAL_SERVER_ERROR, 500));
}

export async function stubQuickListApi(page: Page, options: QuickListApiOptions = {}): Promise<QuickListApiLog> {
  const entries: Entry[] = [...(options.entries ?? [])];
  const plans = new Map<string, SortOutcome & { readsLeft: number }>();
  const writes: QuickListApiLog["writes"] = [];
  const lists = STARTER_LISTS;
  let failCaptures = options.failCaptures ?? 0;
  let failUpdates = options.failUpdates ?? 0;
  let failListReads = options.failListReads ?? 0;
  let entryReads = 0;
  let captured = 0;

  const plan = (entry: Entry) => {
    const outcome = options.sort?.(entry.text) ?? null;
    if (outcome === null) plans.delete(entry.id);
    else plans.set(entry.id, { ...outcome, readsLeft: outcome.afterReads ?? 1 });
  };

  const runCategorizer = () => {
    for (const entry of entries) {
      const outcome = plans.get(entry.id);
      if (outcome === undefined || entry.category_status !== CATEGORY_STATUS.PENDING) continue;
      outcome.readsLeft -= 1;
      if (outcome.readsLeft > 0) continue;
      plans.delete(entry.id);
      entry.category_status = outcome.status;
      entry.category_error = outcome.error ?? null;
      entry.suggested_list_id = outcome.suggestedListId ?? null;
      if (outcome.listId !== undefined) entry.list_id = outcome.listId;
    }
  };

  const findEntry = (id: string) => entries.find((entry) => entry.id === id);

  await page.route(apiPath(LISTS_PATH), async (route) => {
    if (options.holdListReads) await options.holdListReads.wait;
    if (failListReads > 0) {
      failListReads -= 1;
      return failed(route);
    }
    return route.fulfill(json(lists.map((list) => withOpenCount(list, entries))));
  });

  await page.route(apiPath(ENTRIES_PATH), async (route) => {
    const request = route.request();
    if (request.method() === "GET") {
      entryReads += 1;
      runCategorizer();
      const params = new URL(request.url()).searchParams;
      const limit = Number(params.get("limit") ?? DEFAULT_PAGE_SIZE);
      const start = Number(params.get("cursor") ?? 0);
      const found = entries.filter((entry) => matches(entry, params)).sort(newestFirst);
      const items = found.slice(start, start + limit);
      const hasMore = start + limit < found.length;
      const body: EntryListPage = { items, has_more: hasMore, next_cursor: hasMore ? String(start + limit) : null };
      return route.fulfill(json(body));
    }
    const sent = recordWrite(writes, request) as EntryCreateRequest;
    if (options.holdCaptures) await options.holdCaptures.wait;
    if (failCaptures > 0) {
      failCaptures -= 1;
      return failed(route);
    }
    const existing = entries.find((entry) => entry.client_id === sent.client_id);
    if (existing) return route.fulfill(json(existing, 200));
    captured += 1;
    const entry: Entry = {
      id: `00000000-0000-0000-0002-${String(captured).padStart(12, "0")}`,
      list_id: UNSORTED.id,
      text: sent.text.trim(),
      client_id: sent.client_id,
      captured_at: sent.captured_at,
      category_status: CATEGORY_STATUS.PENDING,
      confidence: null,
      category_error: null,
      suggested_list_id: null,
      done: false,
      consume_tag: null,
      created_at: sent.captured_at,
      updated_at: sent.captured_at,
    };
    entries.push(entry);
    plan(entry);
    return route.fulfill(json(entry, 201));
  });

  await page.route(apiPath(CATEGORIZE_PATH), async (route) => {
    recordWrite(writes, route.request());
    const entry = findEntry(CATEGORIZE_PATH.exec(pathUnderBase(new URL(route.request().url())) ?? "")?.[1] ?? "");
    if (entry === undefined) return route.fulfill(json(NOT_FOUND_BODY, 404));
    entry.category_status = CATEGORY_STATUS.PENDING;
    entry.category_error = null;
    entry.suggested_list_id = null;
    entry.confidence = null;
    entry.updated_at = new Date().toISOString();
    plan(entry);
    return route.fulfill(json(entry, 202));
  });

  await page.route(apiPath(ENTRY_PATH), async (route) => {
    const request = route.request();
    const entry = findEntry(ENTRY_PATH.exec(pathUnderBase(new URL(request.url())) ?? "")?.[1] ?? "");
    const changes = (recordWrite(writes, request) ?? {}) as EntryUpdateRequest;
    if (entry === undefined) return route.fulfill(json(NOT_FOUND_BODY, 404));
    if (request.method() === "DELETE") {
      entries.splice(entries.indexOf(entry), 1);
      return route.fulfill({ status: 204, body: "" });
    }
    if (failUpdates > 0) {
      failUpdates -= 1;
      return failed(route);
    }
    const awaitingSort =
      entry.category_status === CATEGORY_STATUS.PENDING || entry.category_status === CATEGORY_STATUS.FAILED;
    const decided = changes.list_id !== undefined && (changes.list_id !== entry.list_id || awaitingSort);
    if (changes.done !== undefined) entry.done = changes.done;
    if (decided && changes.list_id !== undefined) {
      entry.list_id = changes.list_id;
      entry.category_status = CATEGORY_STATUS.CORRECTED;
      entry.category_error = null;
      entry.suggested_list_id = null;
      plans.delete(entry.id);
    }
    const onConsumeList = lists.find((list) => list.id === entry.list_id)?.kind === LIST_KIND.CONSUME;
    if (!onConsumeList) entry.consume_tag = null;
    else if (changes.consume_tag !== undefined) entry.consume_tag = changes.consume_tag;
    return route.fulfill(json(entry));
  });

  return { writes, entries: () => [...entries], entryReads: () => entryReads };
}
