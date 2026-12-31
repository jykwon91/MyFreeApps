import { PLACE_LIST_TAG, SEARCH_TAG, VISIT_LIST_TAG } from "../constants/apiTags";
import { FIRST_PAGE_CURSOR, RECENT_VISITS_LIMIT, VISITS_PAGE_SIZE } from "../constants/paging";
import type { ExtractDishesRequest } from "../types/visit/extract-dishes-request";
import type { ExtractDishesResponse } from "../types/visit/extract-dishes-response";
import type { ListVisitsArgs } from "../types/visit/list-visits-args";
import type { UpdateVisitArgs } from "../types/visit/update-visit-args";
import type { Visit } from "../types/visit/visit";
import type { VisitCreateRequest } from "../types/visit/visit-create-request";
import type { VisitListPage } from "../types/visit/visit-list-page";
import { foodLogApi } from "./foodLogApi";

export const visitsApi = foodLogApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /visits, newest first, a page at a time; a `placeId` is one place's visits. */
    listVisits: build.infiniteQuery<VisitListPage, ListVisitsArgs, string | null>({
      infiniteQueryOptions: {
        initialPageParam: FIRST_PAGE_CURSOR,
        getNextPageParam: (lastPage) => lastPage.next_cursor,
      },
      query: ({ queryArg, pageParam }) => ({
        url: "/visits",
        method: "GET",
        params: { place_id: queryArg.placeId, limit: VISITS_PAGE_SIZE, cursor: pageParam ?? undefined },
      }),
      providesTags: [VISIT_LIST_TAG],
    }),
    /** The newest few visits, for the Now tab. */
    getRecentVisits: build.query<VisitListPage, void>({
      query: () => ({ url: "/visits", method: "GET", params: { limit: RECENT_VISITS_LIMIT } }),
      providesTags: [VISIT_LIST_TAG],
    }),
    /**
     * POST /visits: the same client_id answers the first visit again (200), so a retry is safe. A visit that says
     * whether the owner would return moves its place onto the go-back or skip list, so those reload too.
     */
    createVisit: build.mutation<Visit, VisitCreateRequest>({
      query: (body) => ({ url: "/visits", method: "POST", data: body }),
      invalidatesTags: [VISIT_LIST_TAG, PLACE_LIST_TAG, SEARCH_TAG],
    }),
    /** PATCH /visits/{id}: only what is sent changes. A would_return moves the place between the go-back and skip lists. */
    updateVisit: build.mutation<Visit, UpdateVisitArgs>({
      query: ({ visitId, changes }) => ({ url: `/visits/${visitId}`, method: "PATCH", data: changes }),
      invalidatesTags: [VISIT_LIST_TAG, PLACE_LIST_TAG, SEARCH_TAG],
    }),
    /**
     * POST /visits/extract-dishes: suggestions from the words of a voice memo. A mutation, so the transcript is never
     * cached under a query key, and it saves nothing: the owner confirms the suggestions before they are saved.
     */
    extractDishes: build.mutation<ExtractDishesResponse, ExtractDishesRequest>({
      query: (body) => ({ url: "/visits/extract-dishes", method: "POST", data: body }),
    }),
  }),
});

export const { useListVisitsInfiniteQuery, useGetRecentVisitsQuery, useUpdateVisitMutation, useExtractDishesMutation } = visitsApi;
