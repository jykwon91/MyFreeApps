import type { LoadMoreMessages } from "@platform/core/types/paging/load-more-messages";

/** GET /entries has no total, so the footer counts what's on screen. */
export const ENTRIES_LOAD_MORE_MESSAGES: LoadMoreMessages = {
  showingCount: (shown) => `Showing ${shown} notes`,
  couldntLoadMore: "Couldn't load more notes.",
  loadMore: "Load more",
  loadingMore: "Loading more…",
  tryAgain: "Try again",
};
