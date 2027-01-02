import { PLACE_LIST_TAG } from "../constants/apiTags";
import { FIRST_PAGE_CURSOR, PLACES_PAGE_SIZE } from "../constants/paging";
import type { ListPlacesArgs } from "../types/place/list-places-args";
import type { NearbyArgs } from "../types/place/nearby-args";
import type { Place } from "../types/place/place";
import type { PlaceCreateRequest } from "../types/place/place-create-request";
import type { PlaceListPage } from "../types/place/place-list-page";
import type { PlaceLookupResponse } from "../types/place/place-lookup-response";
import type { UpdatePlaceArgs } from "../types/place/update-place-args";
import { foodLogApi } from "./foodLogApi";

export const placesApi = foodLogApi.injectEndpoints({
  endpoints: (build) => ({
    /** GET /places, newest first, a page at a time; the go-back and skip lists are this with a `listState`. */
    listPlaces: build.infiniteQuery<PlaceListPage, ListPlacesArgs, string | null>({
      infiniteQueryOptions: {
        initialPageParam: FIRST_PAGE_CURSOR,
        getNextPageParam: (lastPage) => lastPage.next_cursor,
      },
      query: ({ queryArg, pageParam }) => ({
        url: "/places",
        method: "GET",
        params: { list_state: queryArg.listState, limit: PLACES_PAGE_SIZE, cursor: pageParam ?? undefined },
      }),
      providesTags: [PLACE_LIST_TAG],
    }),
    getPlace: build.query<Place, string>({
      query: (placeId) => ({ url: `/places/${placeId}`, method: "GET" }),
      providesTags: (_result, _error, placeId) => [{ type: "Place", id: placeId }],
    }),
    /** POST /places: the same client_id (or OpenStreetMap element) answers the first place again, so a retry is safe. */
    createPlace: build.mutation<Place, PlaceCreateRequest>({
      query: (body) => ({ url: "/places", method: "POST", data: body }),
      invalidatesTags: [PLACE_LIST_TAG],
    }),
    updatePlace: build.mutation<Place, UpdatePlaceArgs>({
      query: ({ placeId, changes }) => ({ url: `/places/${placeId}`, method: "PATCH", data: changes }),
      invalidatesTags: (_result, _error, { placeId }) => [{ type: "Place", id: placeId }, PLACE_LIST_TAG],
    }),
    /**
     * GET /places/nearby: eating places near the owner, from OpenStreetMap, for one tap of "Find places". A mutation, not
     * a query, so nothing is cached under the coordinates and a second tap always asks again.
     */
    findNearbyPlaces: build.mutation<PlaceLookupResponse, NearbyArgs>({
      query: ({ lat, lng }) => ({ url: "/places/nearby", method: "GET", params: { lat, lng } }),
    }),
    /** GET /places/search: a typed search of OpenStreetMap. Each one spends the day's lookups, so it is sent on submit, never per keystroke. */
    searchPlaces: build.mutation<PlaceLookupResponse, string>({
      query: (q) => ({ url: "/places/search", method: "GET", params: { q } }),
    }),
  }),
});

export const {
  useListPlacesInfiniteQuery,
  useGetPlaceQuery,
  useUpdatePlaceMutation,
  useFindNearbyPlacesMutation,
  useSearchPlacesMutation,
} = placesApi;

