import { ChipButton, LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import { CHIP_ACTION } from "@myquicklist/api-client/constants/chipAction";
import { CHIP_TONE } from "@myquicklist/api-client/constants/chipTone";
import { CONSUME_TAG_LABELS } from "@myquicklist/api-client/constants/consumeTag";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { entryChip } from "@myquicklist/api-client/utils/chipLabel";
import { isUnsaved } from "@myquicklist/api-client/utils/isUnsaved";
import { useState } from "react";
import { Text, View, type AccessibilityActionEvent, type TextStyle, type ViewStyle } from "react-native";
import { ROW_ACTION } from "../../constants/rowAction";
import { TEST_IDS } from "../../constants/testIds";
import { useEntryRowActions } from "../../hooks/useEntryRowActions";
import type { EntryRowContext } from "../../types/EntryRowContext";
import { rowAccessibilityActions } from "../../utils/rowAccessibilityActions";
import EntryChipButton from "./EntryChipButton";
import EntryDoneBox from "./EntryDoneBox";
import MoveSheet from "./MoveSheet";
import SwipeToDelete from "./SwipeToDelete";
import TagSheet from "./TagSheet";

interface EntryRowProps {
  entry: Entry;
  context: EntryRowContext;
}

/**
 * One note: its words, its chip (the move sheet), the done box on a checklist
 * and the tag on a watch-and-listen list. Swipe left to delete. Everything the
 * buttons and the swipe do is also on the words' screen-reader actions. Until
 * the server has the note, its controls are disabled.
 */
export default function EntryRow({ entry, context }: EntryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const { lists, listsById, stalledIds, requestDelete } = context;
  const actions = useEntryRowActions(entry.id, listsById);
  const [isMoveOpen, setIsMoveOpen] = useState(false);
  const [isTagOpen, setIsTagOpen] = useState(false);
  const chip = entryChip(entry, listsById, stalledIds.has(entry.client_id));
  const unsaved = isUnsaved(entry);
  const kind = listsById.get(entry.list_id)?.kind;
  const isChecklist = kind === LIST_KIND.CHECKLIST;
  const isConsume = kind === LIST_KIND.CONSUME;
  const confirm = chip.action !== null && chip.action.kind === CHIP_ACTION.CONFIRM ? chip.action : null;
  const retry = chip.action !== null && chip.action.kind === CHIP_ACTION.RETRY ? chip.action : null;
  const isStalled = chip.tone === CHIP_TONE.STALLED;
  const tagLabel = entry.consume_tag === null ? ENTRY_COPY.addTag : CONSUME_TAG_LABELS[entry.consume_tag];
  const deleteEntry = () => requestDelete(entry.id);
  const textStyle: TextStyle = entry.done
    ? { fontSize: fontSize.md, color: colors.mutedForeground, textDecorationLine: "line-through" }
    : { fontSize: fontSize.md, color: colors.foreground };
  // At a large text size the controls stack, so none is squeezed off the row.
  const controlsStyle: ViewStyle = isLargeText
    ? { flexDirection: "column", alignItems: "flex-start", gap: spacing.sm }
    : { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm };
  const accessibilityActions = rowAccessibilityActions({
    isUnsaved: unsaved,
    confirmLabel: confirm === null ? null : confirm.ariaLabel,
    canRetry: retry !== null || isStalled,
    isChecklist,
    isConsume,
    isDone: entry.done,
  });

  function onAccessibilityAction(event: AccessibilityActionEvent): void {
    switch (event.nativeEvent.actionName) {
      case ROW_ACTION.MOVE:
        setIsMoveOpen(true);
        break;
      case ROW_ACTION.CONFIRM:
        if (confirm !== null) actions.move(confirm.listId);
        break;
      case ROW_ACTION.RETRY:
        actions.retrySort();
        break;
      case ROW_ACTION.DONE:
        actions.setDone(!entry.done);
        break;
      case ROW_ACTION.TAG:
        setIsTagOpen(true);
        break;
      case ROW_ACTION.DELETE:
        deleteEntry();
        break;
    }
  }

  return (
    <SwipeToDelete enabled={!unsaved} onDelete={deleteEntry}>
      <View
        style={{
          flexDirection: "row",
          gap: spacing.sm,
          paddingVertical: spacing.sm,
          paddingHorizontal: spacing.lg,
          borderBottomWidth: 1,
          borderBottomColor: colors.border,
          backgroundColor: colors.background,
        }}
        testID={TEST_IDS.entryRow}
      >
        {isChecklist ? <EntryDoneBox disabled={unsaved} done={entry.done} onToggle={actions.setDone} text={entry.text} /> : null}
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text accessibilityActions={accessibilityActions} onAccessibilityAction={onAccessibilityAction} style={textStyle} testID={TEST_IDS.entryText}>
            {entry.text}
          </Text>
          <View style={controlsStyle}>
            <EntryChipButton chip={chip} disabled={unsaved} onPress={() => setIsMoveOpen(true)} />
            {confirm !== null ? (
              <ChipButton accessibilityLabel={confirm.ariaLabel} disabled={unsaved} label={confirm.label} onPress={() => actions.move(confirm.listId)} />
            ) : null}
            {retry !== null ? (
              <LoadingButton isLoading={actions.isRetrying} loadingText={retry.label} onPress={actions.retrySort} testID={TEST_IDS.chipAction} variant="ghost">
                {retry.label}
              </LoadingButton>
            ) : null}
            {isConsume ? (
              <View testID={TEST_IDS.entryTag}>
                <ChipButton accessibilityLabel={`${ENTRY_COPY.tagMenuLabel}: ${tagLabel}`} disabled={unsaved} label={tagLabel} onPress={() => setIsTagOpen(true)} />
              </View>
            ) : null}
          </View>
        </View>
        <MoveSheet
          canRetry={isStalled}
          currentListId={entry.list_id}
          isOpen={isMoveOpen}
          lists={lists}
          onClose={() => setIsMoveOpen(false)}
          onDelete={deleteEntry}
          onMove={actions.move}
          onRetry={actions.retrySort}
        />
        {isConsume ? <TagSheet isOpen={isTagOpen} onChange={actions.setTag} onClose={() => setIsTagOpen(false)} tag={entry.consume_tag} /> : null}
      </View>
    </SwipeToDelete>
  );
}
