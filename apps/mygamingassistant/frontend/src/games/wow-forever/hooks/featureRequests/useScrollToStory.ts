import { useEffect } from "react";
import { BOARD_SECTION_ID } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";

/** Scrolls a board card into view — the story a `?r=` link points at, once it is on the page. */
export function useScrollToStory(storyId: string | null): void {
  useEffect(() => {
    if (storyId === null) return;
    // Scoped to the board: the submit result above may show the same story.
    document
      .querySelector(`#${BOARD_SECTION_ID} [data-story-id="${CSS.escape(storyId)}"]`)?.scrollIntoView({ block: "start" });
  }, [storyId]);
}
