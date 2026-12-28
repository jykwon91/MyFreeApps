import { useTheme } from "@platform/mobile";
import { LISTS_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_EMPTY_KIND } from "@myquicklist/api-client/constants/listEmptyKind";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { listEmptyKind } from "@myquicklist/api-client/utils/listEmptyKind";
import { Text, View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";
import type { ListingFrame } from "../../types/ListingFrame";
import type { ListsListings } from "../../types/ListsListings";
import EntryListingView from "./EntryListingView";
import ListEmptyState from "./ListEmptyState";
import ShowDoneToggle from "./ShowDoneToggle";

interface ListPanelProps {
  list: QuickList;
  listings: ListsListings;
  frame: ListingFrame;
}

/**
 * One list's notes, newest first. A checklist shows its open notes, with the
 * done ones behind "Show done"; one with nothing open but some done says
 * "All done", whose button shows them.
 */
export default function ListPanel({ list, listings, frame }: ListPanelProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { open, done, isDoneShown, toggleDone } = listings;
  const isChecklist = list.kind === LIST_KIND.CHECKLIST;
  const nothingOpen = open.entries !== undefined && open.entries.length === 0;
  const emptyKind = listEmptyKind(list, done.shownCount > 0);
  const waitingForDone = isChecklist && nothingOpen && done.isLoading;
  // "All done" carries its own Show done button; the toggle comes back once they're shown.
  const toggleInEmptyState = nothingOpen && !isDoneShown && emptyKind === LIST_EMPTY_KIND.ALL_DONE;
  const empty = waitingForDone ? null : <ListEmptyState kind={emptyKind} onShowDone={toggleDone} />;
  return (
    <View style={{ gap: spacing.sm }}>
      <EntryListingView empty={empty} frame={frame} listing={open} testID={TEST_IDS.listEntries} />
      {isChecklist && !toggleInEmptyState ? <ShowDoneToggle isShown={isDoneShown} onToggle={toggleDone} /> : null}
      {isChecklist && isDoneShown ? (
        <EntryListingView
          empty={<Text style={{ paddingHorizontal: spacing.lg, fontSize: fontSize.sm, color: colors.mutedForeground }}>{LISTS_COPY.noneDone}</Text>}
          frame={frame}
          listing={done}
          testID={TEST_IDS.doneEntries}
        />
      ) : null}
    </View>
  );
}
