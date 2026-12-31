import { useListPlacesInfiniteQuery } from "@myfoodlog/api-client/store/placesApi";
import type { ListState } from "@myfoodlog/api-client/types/place/list-state";
import { EmptyState, SectionError } from "@platform/mobile";
import { useMemo } from "react";
import { PLACES_COPY } from "../../constants/places";
import type { PlacesFilter } from "../../types/PlacesFilter";
import LoadMoreButton from "./LoadMoreButton";
import PlaceListSkeleton from "./PlaceListSkeleton";
import PlaceRow from "./PlaceRow";

interface PlaceListingProps {
  filter: PlacesFilter;
}

function emptyCopy(filter: PlacesFilter): { heading: string; body: string } {
  if (filter === "go_back") return { heading: PLACES_COPY.goBackHeading, body: PLACES_COPY.goBackBody };
  if (filter === "skip") return { heading: PLACES_COPY.skipHeading, body: PLACES_COPY.skipBody };
  return { heading: PLACES_COPY.heading, body: PLACES_COPY.body };
}

/** The owner's places, newest first, all of them or one list, a page at a time. */
export default function PlaceListing({ filter }: PlaceListingProps) {
  const listState: ListState | undefined = filter === "all" ? undefined : filter;
  const places = useListPlacesInfiniteQuery({ listState });
  const items = useMemo(() => places.data?.pages.flatMap((page) => page.items) ?? [], [places.data]);
  if (places.isLoading) return <PlaceListSkeleton />;
  if (places.isError && items.length === 0) {
    return <SectionError message={PLACES_COPY.loadFailed} onRetry={() => places.refetch()} retryLabel={PLACES_COPY.retry} retryingLabel={PLACES_COPY.retrying} />;
  }
  if (items.length === 0) return <EmptyState {...emptyCopy(filter)} />;
  return (
    <>
      {items.map((place) => (
        <PlaceRow key={place.id} place={place} />
      ))}
      {places.hasNextPage ? <LoadMoreButton isLoading={places.isFetchingNextPage} label={PLACES_COPY.loadMore} loadingLabel={PLACES_COPY.loadingMore} onPress={() => void places.fetchNextPage()} /> : null}
    </>
  );
}
