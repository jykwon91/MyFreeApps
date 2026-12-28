import { OptionRow, OptionSheet } from "@platform/mobile";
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
}

/** "Move to…": every list (the note's own ticked), then Try sorting again (for a stalled note) and Delete. */
export default function MoveSheet({ isOpen, lists, currentListId, canRetry, onMove, onRetry, onDelete, onClose }: MoveSheetProps) {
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
        <View>
          {canRetry ? (
            <View testID={TEST_IDS.moveSheetRetry}>
              <OptionRow isSelected={false} label={CHIP_COPY.trySortingAgain} onPress={() => choose(onRetry)} />
            </View>
          ) : null}
          <View testID={TEST_IDS.moveSheetDelete}>
            <OptionRow isSelected={false} label={ENTRY_COPY.deleteNow} onPress={() => choose(onDelete)} />
          </View>
        </View>
      }
      isOpen={isOpen}
      onClose={onClose}
      onSelect={(listId) => choose(() => moveTo(listId))}
      options={options}
      title={ENTRY_COPY.moveSheetTitle}
      value={currentListId}
    />
  );
}
