import { BOARD_SECTION_ID } from "@mygamingassistant/api-client/wow/data/featureRequests/featureRequestBoard";
import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { ideasCountLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import { isFilteredBoard } from "@mygamingassistant/api-client/wow/lib/featureRequests/boardParams";
import type { SuggestPageState } from "@mygamingassistant/api-client/wow/types/featureRequests/suggestPageState";
import { LoadingButton, SectionError, useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { REFRESHING_OPACITY } from "../../../constants/wowFade";
import { SUGGEST_MESSAGES, SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import BoardEmpty from "./BoardEmpty";
import BoardFilters from "./BoardFilters";
import BoardList from "./BoardList";
import BoardSkeleton from "./BoardSkeleton";
import { useScrollToCard } from "./useScrollToCard";

interface FeatureBoardProps {
  page: SuggestPageState;
  onWriteIdea: () => void;
}

/** "What players are asking for": the filters, the cards with "Me too", and "Show more". Loads on its own: the form works whether or not it does. */
export default function FeatureBoard({ page, onWriteIdea }: FeatureBoardProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { board, filters, updateFilters, meToo, myIdeas, pinned, scrollTarget, clearFilters } = page;
  const registerHighlight = useScrollToCard(scrollTarget);
  const hasCount = !board.isLoading && !board.isError;
  const isEmpty = hasCount && board.stories.length === 0;
  useAnnouncement(hasCount ? ideasCountLabel(board.total) : undefined, "polite", { onChangeOnly: true });

  return (
    <View accessibilityLabel={SUGGEST_COPY.boardHeading} nativeID={BOARD_SECTION_ID} style={{ gap: spacing.md }} testID={SUGGEST_TEST_IDS.board}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "baseline", justifyContent: "space-between", gap: spacing.sm }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {SUGGEST_COPY.boardHeading}
        </Text>
        {hasCount ? (
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }} testID={SUGGEST_TEST_IDS.boardCount}>
            {ideasCountLabel(board.total)}
          </Text>
        ) : null}
      </View>
      {pinned !== null ? <BoardList highlight={pinned.id} meToo={meToo} mine={myIdeas.mine} onHighlightRef={registerHighlight} stories={[pinned]} /> : null}
      {board.isLoading ? <BoardSkeleton /> : null}
      {board.isLoading ? null : (
        <View aria-busy={board.isStale} style={{ gap: spacing.md, opacity: board.isStale ? REFRESHING_OPACITY : 1 }}>
          {/* Kept on an error too: a filter that fails has to be changeable, not only retried. */}
          <BoardFilters filters={filters} onChange={updateFilters} />
          {board.isError ? (
            <SectionError
              isRetrying={board.isFetching}
              message={SUGGEST_COPY.boardError}
              onRetry={board.refetch}
              retryLabel={SUGGEST_UI.retry}
              retryingLabel={SUGGEST_MESSAGES.retrying}
            />
          ) : null}
          {hasCount && isEmpty ? (
            <BoardEmpty onClearFilters={clearFilters} onWriteIdea={onWriteIdea} variant={isFilteredBoard(filters) ? "filtered" : "none"} />
          ) : null}
          {hasCount && !isEmpty ? (
            <BoardList highlight={filters.highlight} meToo={meToo} mine={myIdeas.mine} onHighlightRef={registerHighlight} stories={board.stories} />
          ) : null}
          {hasCount && board.hasNextPage ? (
            <LoadingButton isLoading={board.isFetchingNextPage} loadingText={SUGGEST_UI.loadingMore} onPress={board.fetchNextPage} variant="secondary">
              {SUGGEST_UI.showMore}
            </LoadingButton>
          ) : null}
        </View>
      )}
    </View>
  );
}
