import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { baseApi } from "@platform/core/store/baseApi";
import { CATEGORIZE_FIELDS, NO_FIELDS } from "../constants/entryFields";
import { ENTRIES_PAGE_SIZE, FIRST_ENTRIES_CURSOR, RECENT_ENTRIES_LIMIT } from "../constants/entryLimits";
import type { Entry } from "../types/entry/entry";
import type { EntryCreateRequest } from "../types/entry/entry-create-request";
import type { EntryListPage } from "../types/entry/entry-list-page";
import type { EntryUpdate } from "../types/entry/entry-update";
import type { ListEntriesArgs } from "../types/entry/list-entries-args";
import type { PeekEntriesArgs } from "../types/entry/peek-entries-args";
import type { UpdateEntryArgs } from "../types/entry/update-entry-args";
import { openCountDeltas, optimisticEntry, staysListed, withChanges } from "../utils/entryChanges";
import { isNewerOrSame } from "../utils/isNewerOrSame";
import { isUnsaved } from "../utils/isUnsaved";
import { listsById } from "../utils/listsById";
import { fieldsTouchedBy } from "../utils/fieldsTouchedBy";
import { revertChanges } from "../utils/revertChanges";
import { listsApi } from "./listsApi";
import { beginSave, endSave, fieldsOnlyThisSaveSet, isSaving } from "./savesInFlight";

const apiWithTags = baseApi.enhanceEndpoints({ addTagTypes: ["QuickList", "Entry"] });

const ENTRY_LIST_TAG = { type: "Entry", id: "LIST" } as const;
// A listing of only open (done=false) or only done notes, so ticking a note done
// reloads the other one and leaves the row being ticked where it is.
const OPEN_ENTRIES_TAG = { type: "Entry", id: "OPEN" } as const;
const DONE_ENTRIES_TAG = { type: "Entry", id: "DONE" } as const;
const QUICK_LIST_TAG = { type: "QuickList", id: "LIST" } as const;

function listingTags(args: ListEntriesArgs) {
  if (args.done === true) return [ENTRY_LIST_TAG, DONE_ENTRIES_TAG];
  if (args.done === false) return [ENTRY_LIST_TAG, OPEN_ENTRIES_TAG];
  return [ENTRY_LIST_TAG];
}

function updateIn(items: Entry[], entryId: string, args: ListEntriesArgs | null, update: EntryUpdate): void {
  const index = items.findIndex((item) => item.id === entryId);
  if (index === -1) return;
  const next = update({ ...items[index]! }, args);
  if (next === null) items.splice(index, 1);
  else items[index] = next;
}

/** `next` wherever the note is cached, dropped from listings it no longer belongs in (see staysListed). */
function settledAs(next: Entry): EntryUpdate {
  return (_entry, args) => (args === null || staysListed(next, args) ? next : null);
}

/** The note with `changes` applied, dropped from listings it no longer belongs in. */
function changedBy(changes: UpdateEntryArgs["changes"], byId: ReturnType<typeof listsById>): EntryUpdate {
  return (entry, args) => settledAs(withChanges(entry, changes, byId))(entry, args);
}

/** The refused save's own fields put back on the note as it is now (revertChanges). */
function revertedFrom(before: Entry, fields: ReadonlySet<keyof Entry>): EntryUpdate {
  return (entry) => revertChanges(entry, before, fields);
}

/** `next` wherever the note is cached, left in every listing: a sort the page watched stays on screen. */
function replacedBy(next: Entry): EntryUpdate {
  return () => next;
}

export const entriesApi = apiWithTags.injectEndpoints({
  endpoints: (build) => ({
    /** "Just captured": the newest notes on every list. */
    getRecentEntries: build.query<EntryListPage, void>({
      query: () => ({ url: "/entries", method: "GET", params: { limit: RECENT_ENTRIES_LIMIT } }),
      providesTags: [ENTRY_LIST_TAG],
    }),
    /**
     * GET /entries, newest capture first, a page at a time: each page asks for
     * the rows after the previous page's `next_cursor`, so a note captured
     * between loads never makes "Load more" repeat or skip one.
     */
    listEntries: build.infiniteQuery<EntryListPage, ListEntriesArgs, string | null>({
      infiniteQueryOptions: {
        initialPageParam: FIRST_ENTRIES_CURSOR,
        getNextPageParam: (lastPage) => lastPage.next_cursor,
      },
      query: ({ queryArg, pageParam }) => ({
        url: "/entries",
        method: "GET",
        params: {
          list_id: queryArg.listId,
          done: queryArg.done,
          q: queryArg.q || undefined,
          limit: ENTRIES_PAGE_SIZE,
          cursor: pageParam ?? undefined,
        },
      }),
      providesTags: (_result, _error, args) => listingTags(args),
    }),
    /**
     * The first page of a listing, read while notes on screen wait on the
     * categorizer: each note it returns is written into every cached listing
     * in place (one page, not every loaded one), and the counts reload once
     * any of them has changed status. A polled copy older than the cached one
     * (by updated_at), or of a note with a save still in flight, is skipped:
     * a poll that started before a tick must not undo it.
     */
    peekEntries: build.query<EntryListPage, PeekEntriesArgs>({
      query: ({ listing, limit }) => ({
        url: "/entries",
        method: "GET",
        params: { list_id: listing.listId, done: listing.done, q: listing.q || undefined, limit },
      }),
      keepUnusedDataFor: 0,
      async onQueryStarted(_args, { dispatch, getState, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          let statusChanged = false;
          for (const entry of data.items) {
            const cached = cachedEntry(getState(), entry.id);
            if (cached === undefined || isSaving(entry.id) || !isNewerOrSame(entry, cached)) continue;
            if (cached.category_status !== entry.category_status) statusChanged = true;
            patchEntryEverywhere(dispatch, getState(), entry.id, replacedBy(entry));
          }
          if (statusChanged) dispatch(entriesApi.util.invalidateTags([QUICK_LIST_TAG]));
        } catch {
          // A missed look; the next one tries again.
        }
      },
    }),
    /**
     * POST /entries. The note shows at the top of "Just captured" at once. Its
     * row is then replaced (or, if a reload dropped it meanwhile, added) by
     * client_id when the server answers, or removed by client_id if the save
     * fails: never by restoring an older copy of the list over newer rows.
     */
    captureEntry: build.mutation<Entry, EntryCreateRequest>({
      query: (data) => ({ url: "/entries", method: "POST", data }),
      invalidatesTags: (result) => (result ? [ENTRY_LIST_TAG, QUICK_LIST_TAG] : []),
      async onQueryStarted(request, { dispatch, getState, queryFulfilled }) {
        const lists = listsApi.endpoints.getLists.select()(getState()).data ?? [];
        const unsortedId = lists.find((list) => list.is_system)?.id ?? "";
        const shown = optimisticEntry(request, unsortedId);
        dispatch(
          entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
            const rest = draft.items.filter((item) => item.client_id !== request.client_id);
            draft.items = [shown, ...rest].slice(0, RECENT_ENTRIES_LIMIT);
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
              const rest = draft.items.filter((item) => item.client_id !== request.client_id);
              draft.items = [data, ...rest].slice(0, RECENT_ENTRIES_LIMIT);
            }),
          );
        } catch {
          dispatch(
            entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
              draft.items = draft.items.filter((item) => !(item.client_id === request.client_id && isUnsaved(item)));
            }),
          );
        }
      },
    }),
    /**
     * PATCH /entries/{id}: move, done or tag. Applied to every cached listing
     * (and the open counts) at once. If the server refuses, only the fields
     * this save changed go back, by id, on the note as it is now (a later save
     * that succeeded keeps its change), and the listings and counts reload.
     * A move reloads every listing; done reloads the other open/done listing.
     */
    updateEntry: build.mutation<Entry, UpdateEntryArgs>({
      query: ({ id, changes }) => ({ url: `/entries/${id}`, method: "PATCH", data: changes }),
      invalidatesTags: (result, _error, { changes }) => {
        if (!result) return [];
        if (changes.list_id !== undefined) return [ENTRY_LIST_TAG, QUICK_LIST_TAG];
        if (changes.done === true) return [DONE_ENTRIES_TAG, QUICK_LIST_TAG];
        if (changes.done === false) return [OPEN_ENTRIES_TAG, QUICK_LIST_TAG];
        return [QUICK_LIST_TAG];
      },
      async onQueryStarted({ id, changes }, { dispatch, getState, queryFulfilled }) {
        const save = beginSave(id, fieldsTouchedBy(changes));
        try {
          const state = getState();
          const byId = listsById(listsApi.endpoints.getLists.select()(state).data ?? []);
          const before = cachedEntry(state, id);
          patchEntryEverywhere(dispatch, state, id, changedBy(changes, byId));
          if (before !== undefined) {
            const deltas = openCountDeltas(before, withChanges(before, changes, byId));
            dispatch(
              listsApi.util.updateQueryData("getLists", undefined, (draft) => {
                for (const list of draft) list.open_count = Math.max(0, list.open_count + (deltas[list.id] ?? 0));
              }),
            );
          }
          try {
            const { data } = await queryFulfilled;
            patchEntryEverywhere(dispatch, getState(), id, settledAs(data));
          } catch {
            if (before !== undefined) {
              patchEntryEverywhere(dispatch, getState(), id, revertedFrom(before, fieldsOnlyThisSaveSet(save)));
            }
            dispatch(entriesApi.util.invalidateTags([ENTRY_LIST_TAG, QUICK_LIST_TAG]));
          }
        } finally {
          endSave(save);
        }
      },
    }),
    deleteEntry: build.mutation<void, string>({
      query: (id) => ({ url: `/entries/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, error) => (error ? [] : [ENTRY_LIST_TAG, QUICK_LIST_TAG]),
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        const save = beginSave(id, NO_FIELDS);
        try {
          await queryFulfilled;
          patchEntryEverywhere(dispatch, getState(), id, () => null);
        } catch {
          // The note stays where it was; the caller says it couldn't be deleted.
        } finally {
          endSave(save);
        }
      },
    }),
    /** POST /entries/{id}/categorize: ask again now. The server answers with the note back to pending. */
    requestCategorization: build.mutation<Entry, string>({
      query: (id) => ({ url: `/entries/${id}/categorize`, method: "POST" }),
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        const save = beginSave(id, CATEGORIZE_FIELDS);
        try {
          const { data } = await queryFulfilled;
          patchEntryEverywhere(dispatch, getState(), id, replacedBy(data));
        } catch {
          // Nothing was changed on screen; the caller says it couldn't start.
        } finally {
          endSave(save);
        }
      },
    }),
  }),
});

type EntriesState = Parameters<typeof entriesApi.util.selectCachedArgsForQuery>[0];
type EntriesDispatch = ThunkDispatch<EntriesState, unknown, UnknownAction>;

/** The note from the first cached listing that holds it. */
function cachedEntry(state: EntriesState, entryId: string): Entry | undefined {
  const recent = entriesApi.endpoints.getRecentEntries.select()(state).data?.items ?? [];
  const found = recent.find((item) => item.id === entryId);
  if (found !== undefined) return found;
  for (const args of entriesApi.util.selectCachedArgsForQuery(state, "listEntries")) {
    const pages = entriesApi.endpoints.listEntries.select(args)(state).data?.pages ?? [];
    for (const page of pages) {
      const match = page.items.find((item) => item.id === entryId);
      if (match !== undefined) return match;
    }
  }
  return undefined;
}

/** Applies `update` to the note, found by id, in "Just captured" and in every cached listing as they are now. */
function patchEntryEverywhere(dispatch: EntriesDispatch, state: EntriesState, entryId: string, update: EntryUpdate): void {
  dispatch(
    entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
      updateIn(draft.items, entryId, null, update);
    }),
  );
  for (const args of entriesApi.util.selectCachedArgsForQuery(state, "listEntries")) {
    dispatch(
      entriesApi.util.updateQueryData("listEntries", args, (draft) => {
        for (const page of draft.pages) updateIn(page.items, entryId, args, update);
      }),
    );
  }
}

export const {
  useGetRecentEntriesQuery,
  useListEntriesInfiniteQuery,
  useLazyPeekEntriesQuery,
  useCaptureEntryMutation,
  useUpdateEntryMutation,
  useDeleteEntryMutation,
  useRequestCategorizationMutation,
} = entriesApi;
