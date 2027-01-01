import type { Lineup } from "@mygamingassistant/api-client/types/game";
import { useMemo, useRef } from "react";
import type { SectionList } from "react-native";
import { FOCUSED_ROW_VIEW_POSITION, MAX_SCROLL_TRIES } from "../constants/mapBoardLayout";
import type { LineupSection } from "../types/LineupSection";
import { focusedLineupPosition } from "../utils/focusedLineupPosition";

/**
 * Brings the lineup the board was opened on into view, once per lineup, when the list has its rows. A row the list
 * hasn't drawn can't be scrolled to: it says so, we go to where the rows say it is, and try again when the list has
 * grown (up to `MAX_SCROLL_TRIES` times).
 */
export function useScrollToFocusedLineup(sections: readonly LineupSection[], focusedLineupId: string | null, isLoaded: boolean) {
  const listRef = useRef<SectionList<Lineup, LineupSection>>(null);
  const position = useMemo(() => focusedLineupPosition(sections, focusedLineupId), [sections, focusedLineupId]);
  const attempt = useRef<{ lineupId: string | null; isDone: boolean; tries: number }>({ lineupId: null, isDone: false, tries: 0 });

  function scrollToFocused() {
    if (!position || !focusedLineupId) return;
    if (attempt.current.lineupId !== focusedLineupId) attempt.current = { lineupId: focusedLineupId, isDone: false, tries: 0 };
    if (attempt.current.isDone) return;
    // Marked before the call, which can report that the row isn't drawn yet from inside it.
    attempt.current.isDone = true;
    attempt.current.tries += 1;
    listRef.current?.scrollToLocation({ ...position, viewPosition: FOCUSED_ROW_VIEW_POSITION, animated: false });
  }

  function onScrollToIndexFailed(info: { index: number; averageItemLength: number }) {
    listRef.current?.getScrollResponder()?.scrollTo({ y: info.index * info.averageItemLength, animated: false });
    if (attempt.current.tries < MAX_SCROLL_TRIES) attempt.current.isDone = false;
  }

  // Once the lineups are in, a lineup the list doesn't hold is filtered out or isn't on this map (a stale link).
  const isMissing = isLoaded && focusedLineupId !== null && position === null;
  return { listRef, onContentSizeChange: scrollToFocused, onScrollToIndexFailed, isFocusedLineupMissing: isMissing };
}
