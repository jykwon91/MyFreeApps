import type { ThunkDispatch, UnknownAction } from "@reduxjs/toolkit";
import { baseApi } from "@platform/core/store/baseApi";
import { ENTRIES_PAGE_SIZE, FIRST_ENTRIES_CURSOR, RECENT_ENTRIES_LIMIT } from "../constants/entryLimits";
import type { Entry } from "../types/entry/entry";
import type { EntryCreateRequest } from "../types/entry/entry-create-request";
import type { EntryListPage } from "../types/entry/entry-list-page";
import type { ListEntriesArgs } from "../types/entry/list-entries-args";
import type { UpdateEntryArgs } from "../types/entry/update-entry-args";
import { openCountDeltas, optimisticEntry, staysListed, withChanges } from "../utils/entryChanges";
import { listsById } from "../utils/listsById";
import { listsApi } from "./listsApi";

const apiWithTags = baseApi.enhanceEndpoints({ addTagTypes: ["QuickList", "Entry"] });

const ENTRY_LIST_TAG = { type: "Entry", id: "LIST" } as const;
const QUICK_LIST_TAG = { type: "QuickList", id: "LIST" } as const;

/** What a cached copy of a note becomes; null drops it from that listing. */
type EntryUpdate = (entry: Entry, args: ListEntriesArgs | null) => Entry | null;

interface PatchHandle {
  undo: () => void;
}

function updateIn(items: Entry[], entryId: string, args: ListEntriesArgs | null, update: EntryUpdate): void {
  const index = items.findIndex((item) => item.id === entryId);
  if (index === -1) return;
  const next = update({ ...items[index]! }, args);
  if (next === null) items.splice(index, 1);
  else items[index] = next;
}

/** Keeps the note only in the listings it still belongs in (see staysListed). */
function filtered(next: Entry): EntryUpdate {
  return (_entry, args) => (args === null || staysListed(next, args) ? next : null);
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
      providesTags: [ENTRY_LIST_TAG],
    }),
    /**
     * POST /entries. The note shows at the top of "Just captured" at once and
     * goes again if the save fails; the caller resends the same client_id.
     */
    captureEntry: build.mutation<Entry, EntryCreateRequest>({
      query: (data) => ({ url: "/entries", method: "POST", data }),
      invalidatesTags: (result) => (result ? [ENTRY_LIST_TAG, QUICK_LIST_TAG] : []),
      async onQueryStarted(request, { dispatch, getState, queryFulfilled }) {
        const lists = listsApi.endpoints.getLists.select()(getState()).data ?? [];
        const unsortedId = lists.find((list) => list.is_system)?.id ?? "";
        const shown = optimisticEntry(request, unsortedId);
        const patch = dispatch(
          entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
            const rest = draft.items.filter((item) => item.client_id !== request.client_id);
            draft.items = [shown, ...rest].slice(0, RECENT_ENTRIES_LIMIT);
          }),
        );
        try {
          const { data } = await queryFulfilled;
          dispatch(
            entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
              draft.items = draft.items.map((item) => (item.client_id === request.client_id ? data : item));
            }),
          );
        } catch {
          patch.undo();
        }
      },
    }),
    /**
     * PATCH /entries/{id}: move, done or tag. Applied to every cached listing
     * (and the open counts) at once, undone if the server refuses it. Only a
     * move reloads the listings; done and tag reload just the counts.
     */
    updateEntry: build.mutation<Entry, UpdateEntryArgs>({
      query: ({ id, changes }) => ({ url: `/entries/${id}`, method: "PATCH", data: changes }),
      invalidatesTags: (result, _error, { changes }) => {
        if (!result) return [];
        if (changes.list_id === undefined) return [QUICK_LIST_TAG];
        return [ENTRY_LIST_TAG, QUICK_LIST_TAG];
      },
      async onQueryStarted({ id, changes }, { dispatch, getState, queryFulfilled }) {
        const state = getState();
        const byId = listsById(listsApi.endpoints.getLists.select()(state).data ?? []);
        const before = cachedEntry(state, id);
        const patches = patchEntryEverywhere(dispatch, state, id, (entry, args) => {
          const next = withChanges(entry, changes, byId);
          return args === null || staysListed(next, args) ? next : null;
        });
        if (before !== undefined) {
          const deltas = openCountDeltas(before, withChanges(before, changes, byId));
          patches.push(
            dispatch(
              listsApi.util.updateQueryData("getLists", undefined, (draft) => {
                for (const list of draft) list.open_count = Math.max(0, list.open_count + (deltas[list.id] ?? 0));
              }),
            ),
          );
        }
        try {
          const { data } = await queryFulfilled;
          patchEntryEverywhere(dispatch, getState(), id, filtered(data));
        } catch {
          for (const patch of patches) patch.undo();
        }
      },
    }),
    deleteEntry: build.mutation<void, string>({
      query: (id) => ({ url: `/entries/${id}`, method: "DELETE" }),
      invalidatesTags: (_result, error) => (error ? [] : [ENTRY_LIST_TAG, QUICK_LIST_TAG]),
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          await queryFulfilled;
          patchEntryEverywhere(dispatch, getState(), id, () => null);
        } catch {
          // The note stays where it was; the caller says it couldn't be deleted.
        }
      },
    }),
    /** POST /entries/{id}/categorize: ask again now. Answers with the note back to pending. */
    requestCategorization: build.mutation<Entry, string>({
      query: (id) => ({ url: `/entries/${id}/categorize`, method: "POST" }),
      async onQueryStarted(id, { dispatch, getState, queryFulfilled }) {
        try {
          const { data } = await queryFulfilled;
          patchEntryEverywhere(dispatch, getState(), id, filtered(data));
        } catch {
          // Nothing was changed on screen; the caller says it couldn't start.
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

/** Applies `update` to the note in "Just captured" and in every cached listing. */
function patchEntryEverywhere(
  dispatch: EntriesDispatch,
  state: EntriesState,
  entryId: string,
  update: EntryUpdate,
): PatchHandle[] {
  const patches: PatchHandle[] = [
    dispatch(
      entriesApi.util.updateQueryData("getRecentEntries", undefined, (draft) => {
        updateIn(draft.items, entryId, null, update);
      }),
    ),
  ];
  for (const args of entriesApi.util.selectCachedArgsForQuery(state, "listEntries")) {
    patches.push(
      dispatch(
        entriesApi.util.updateQueryData("listEntries", args, (draft) => {
          for (const page of draft.pages) updateIn(page.items, entryId, args, update);
        }),
      ),
    );
  }
  return patches;
}

export const {
  useGetRecentEntriesQuery,
  useListEntriesInfiniteQuery,
  useCaptureEntryMutation,
  useUpdateEntryMutation,
  useDeleteEntryMutation,
  useRequestCategorizationMutation,
} = entriesApi;
