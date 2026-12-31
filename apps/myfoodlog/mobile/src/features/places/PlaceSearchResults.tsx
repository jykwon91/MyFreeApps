import { useSearchVisitsInfiniteQuery } from "@myfoodlog/api-client/store/searchApi";
import type { Reaction } from "@myfoodlog/api-client/types/reaction";
import { EmptyState, SectionError } from "@platform/mobile";
import { useMemo } from "react";
import { PLACES_COPY } from "../../constants/places";
import LoadMoreButton from "./LoadMoreButton";
import PlaceListSkeleton from "./PlaceListSkeleton";
import SearchHitRow from "./SearchHitRow";

interface PlaceSearchResultsProps {
  query: string;
  reaction?: Reaction;
}

/** The dishes, notes and places that match what was typed, a page at a time. */
export default function PlaceSearchResults({ query, reaction }: PlaceSearchResultsProps) {
  const search = useSearchVisitsInfiniteQuery({ q: query, reaction });
  const hits = useMemo(() => search.data?.pages.flatMap((page) => page.items) ?? [], [search.data]);
  if (search.isLoading) return <PlaceListSkeleton />;
  if (search.isError && hits.length === 0) {
    return <SectionError message={PLACES_COPY.searchFailed} onRetry={() => search.refetch()} retryLabel={PLACES_COPY.retry} retryingLabel={PLACES_COPY.retrying} />;
  }
  if (hits.length === 0) return <EmptyState body={PLACES_COPY.noMatchesBody} heading={PLACES_COPY.noMatchesHeading} />;
  return (
    <>
      {hits.map((hit) => (
        <SearchHitRow hit={hit} key={`${hit.visit_id}-${hit.dish_id ?? "visit"}`} />
      ))}
      {search.hasNextPage ? <LoadMoreButton isLoading={search.isFetchingNextPage} label={PLACES_COPY.loadMore} loadingLabel={PLACES_COPY.loadingMore} onPress={() => void search.fetchNextPage()} /> : null}
    </>
  );
}
