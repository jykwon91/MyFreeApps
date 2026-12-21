import { useEffect } from "react";
import { skipToken } from "@reduxjs/toolkit/query/react";
import { useGetFeatureRequestQuery } from "../../api/wowFeatureRequestsApi";
import { isMergedRedirect } from "../../lib/featureRequests/featureRequestGuards";
import type { PinnedStoryState } from "../../types/featureRequests/pinnedStoryState";
import type { PublicStory } from "../../types/featureRequests/publicStory";

/**
 * The story a `?r=<id>` link points at ("View on board", a shared link). When it isn't on the loaded board it's
 * fetched on its own and handed back as `pinned`, to show above the list. A link to a merged story follows to
 * the one it was merged into. `scrollTarget` is the id of the card to bring into view, once it is on screen.
 */
export function usePinnedStory(
  highlight: string | null,
  stories: readonly PublicStory[],
  boardLoaded: boolean,
  onRedirect: (storyId: string) => void,
): PinnedStoryState {
  const onBoard = highlight !== null && stories.some((s) => s.id === highlight);
  const lookupId = highlight !== null && boardLoaded && !onBoard ? highlight : null;
  const { currentData: lookup } = useGetFeatureRequestQuery(lookupId ?? skipToken);
  const redirectTo = lookup !== undefined && isMergedRedirect(lookup) ? lookup.merged_into_id : null;
  const pinned = lookupId !== null && lookup !== undefined && !isMergedRedirect(lookup) ? lookup : null;

  useEffect(() => {
    if (redirectTo !== null) onRedirect(redirectTo);
  }, [redirectTo, onRedirect]);

  return { pinned, scrollTarget: onBoard || pinned !== null ? highlight : null };
}
