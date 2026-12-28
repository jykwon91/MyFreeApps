import { SectionError, StaleDataBanner } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import ListsSkeleton from "./ListsSkeleton";

interface ListsStateProps {
  lists: readonly QuickList[] | undefined;
  isLoading: boolean;
  isError: boolean;
  isRetrying: boolean;
  onRetry: () => void;
}

/** How the lists themselves are: loading (a skeleton), failed (with Try again), or shown from before after a failed refresh. */
export default function ListsState({ lists, isLoading, isError, isRetrying, onRetry }: ListsStateProps) {
  if (lists !== undefined) return <StaleDataBanner isShown={isError} message={LISTS_COPY.staleLists} />;
  if (isLoading || !isError) return <ListsSkeleton />;
  return <SectionError isRetrying={isRetrying} message={LISTS_COPY.loadFailed} onRetry={onRetry} retryLabel={LISTS_COPY.tryAgain} />;
}
