import { LoadingButton, OptionSheet, useTheme } from "@platform/mobile";
import { CHIP_COPY, ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { useMemo } from "react";
import { View } from "react-native";
import { TEST_IDS } from "../../constants/testIds";

interface MoveSheetProps {
  isOpen: boolean;
  lists: readonly QuickList[];
  currentListId: string;
  /** Offers "Try sorting again": the note has been sorting past the polling window. */
  canRetry: boolean;
  onMove: (listId: string) => void;
  onRetry: () => void;
  onDelete: () => void;
  onClose: () => void;
  /** After it has finished closing, such as to put the keyboard back. */
  onClosed?: () => void;
}

/**
 * "Move to…": every list (the note's own ticked). Under them, apart from the
 * choices and as plain buttons, Try sorting again (for a stalled note) and a
 * red Delete.
 */
export default function MoveSheet({ isOpen, lists, currentListId, canRetry, onMove, onRetry, onDelete, onClose, onClosed }: MoveSheetProps) {
  const { colors, spacing } = useTheme();
  const options = useMemo(() => lists.map((list) => ({ value: list.id, label: list.name })), [lists]);

  function moveTo(listId: string): void {
    if (listId !== currentListId) onMove(listId);
  }

  function choose(action: () => void): void {
    onClose();
    action();
  }

  return (
    <OptionSheet
      footer={
        <View style={{ gap: spacing.sm, marginTop: spacing.md, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.border }}>
          {canRetry ? (
            <LoadingButton onPress={() => choose(onRetry)} testID={TEST_IDS.moveSheetRetry} variant="secondary">
              {CHIP_COPY.trySortingAgain}
            </LoadingButton>
          ) : null}
          <LoadingButton onPress={() => choose(onDelete)} testID={TEST_IDS.moveSheetDelete} variant="destructive">
            {ENTRY_COPY.deleteNow}
          </LoadingButton>
        </View>
      }
      isOpen={isOpen}
      onClose={onClose}
      onClosed={onClosed}
      onSelect={(listId) => choose(() => moveTo(listId))}
      options={options}
      title={ENTRY_COPY.moveSheetTitle}
      value={currentListId}
    />
  );
}
