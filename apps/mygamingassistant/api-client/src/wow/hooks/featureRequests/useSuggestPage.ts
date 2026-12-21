import { useCallback, useState } from "react";
import { DEFAULT_BOARD_STATUS } from "../../data/featureRequests/featureRequestBoard";
import { getVoterId } from "../../lib/featureRequests/voterId";
import type { SuggestPageState } from "../../types/featureRequests/suggestPageState";
import { useAboutYou } from "./useAboutYou";
import { useBoardFilters } from "./useBoardFilters";
import { useFeatureBoard } from "./useFeatureBoard";
import { useMeToo } from "./useMeToo";
import { useMyIdeas } from "./useMyIdeas";
import { usePinnedStory } from "./usePinnedStory";
import { useSuggestionSubmit } from "./useSuggestionSubmit";

/**
 * The "Suggest a feature" page's state, for the website and the phone: the form, the board with its filters in the
 * route, "Me too", this device's pending ideas, and the `?r=` story to bring into view.
 */
export function useSuggestPage(): SuggestPageState {
  const [clientId] = useState(getVoterId);
  const [filters, updateFilters] = useBoardFilters();
  const board = useFeatureBoard(filters, clientId);
  const myIdeas = useMyIdeas(board.stories);
  const submit = useSuggestionSubmit(clientId, myIdeas.add);
  const aboutYou = useAboutYou();
  const meToo = useMeToo(board, clientId);

  const highlightStory = useCallback((storyId: string) => updateFilters({ highlight: storyId }), [updateFilters]);
  const followMerge = useCallback(
    (storyId: string) => updateFilters({ highlight: storyId }, { replace: true }),
    [updateFilters],
  );
  const { pinned, scrollTarget } = usePinnedStory(filters.highlight, board.stories, !board.isLoading, followMerge);
  const clearFilters = useCallback(
    () => updateFilters({ status: DEFAULT_BOARD_STATUS, area: null }),
    [updateFilters],
  );

  return { filters, updateFilters, board, myIdeas, submit, aboutYou, meToo, pinned, scrollTarget, highlightStory, clearFilters };
}
