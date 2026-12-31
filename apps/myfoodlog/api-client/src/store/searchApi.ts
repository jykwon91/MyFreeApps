import { SEARCH_TAG } from "../constants/apiTags";
import { FIRST_PAGE_CURSOR, SEARCH_PAGE_SIZE } from "../constants/paging";
import type { SearchArgs } from "../types/search/search-args";
import type { SearchPage } from "../types/search/search-page";
import { foodLogApi } from "./foodLogApi";

export const searchApi = foodLogApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /search: dishes whose name matches, and visits whose notes or place name match, with place and date. */
    searchVisits: build.infiniteQuery<SearchPage, SearchArgs, string | null>({
      infiniteQueryOptions: {
        initialPageParam: FIRST_PAGE_CURSOR,
        getNextPageParam: (lastPage) => lastPage.next_cursor,
      },
      query: ({ queryArg, pageParam }) => ({
        url: "/search",
        method: "GET",
        params: { q: queryArg.q, reaction: queryArg.reaction, limit: SEARCH_PAGE_SIZE, cursor: pageParam ?? undefined },
      }),
      providesTags: [SEARCH_TAG],
    }),
  }),
});

export const { useSearchVisitsInfiniteQuery } = searchApi;
