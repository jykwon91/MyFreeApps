import { LoadMoreFooter } from "@platform/ui";
import { ENTRIES_LOAD_MORE_MESSAGES } from "@myquicklist/api-client/constants/entriesLoadMoreCopy";

interface EntriesFooterProps {
  shown: number;
  hasNextPage: boolean;
  isLoading: boolean;
  isError: boolean;
  onLoadMore: () => void;
}

/** "Load more" under a listing; GET /entries has no total, so it counts what's shown. */
export default function EntriesFooter({ shown, hasNextPage, isLoading, isError, onLoadMore }: EntriesFooterProps) {
  return (
    <LoadMoreFooter
      shown={shown}
      total={shown}
      hasNextPage={hasNextPage}
      isLoading={isLoading}
      isError={isError}
      onLoadMore={onLoadMore}
      messages={ENTRIES_LOAD_MORE_MESSAGES}
    />
  );
}
