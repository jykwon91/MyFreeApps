import { useListPlacesInfiniteQuery } from "@myfoodlog/api-client/store/placesApi";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import { useEffect, useMemo } from "react";
import type { PlacesFilter } from "../types/PlacesFilter";

/** Every place on a list, not a page of them (a map needs them all): the pages load one after another. */
export function useAllPlaces(filter: PlacesFilter) {
  const places = useListPlacesInfiniteQuery({ listState: filter === "all" ? undefined : filter });
  const { hasNextPage, isFetchingNextPage, isError, fetchNextPage } = places;
  useEffect(() => {
    if (hasNextPage && !isFetchingNextPage && !isError) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, isError, fetchNextPage]);
  const items: Place[] = useMemo(() => places.data?.pages.flatMap((page) => page.items) ?? [], [places.data]);
  return { items, isLoading: places.isLoading, isError: places.isError, isLoadingMore: hasNextPage || isFetchingNextPage, refetch: places.refetch };
}
