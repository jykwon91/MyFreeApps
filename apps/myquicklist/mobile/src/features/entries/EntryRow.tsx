import { ChipButton, LoadingButton, useLargeText, useTheme } from "@platform/mobile";
import { CHIP_ACTION } from "@myquicklist/api-client/constants/chipAction";
import { CHIP_TONE } from "@myquicklist/api-client/constants/chipTone";
import { CONSUME_TAG_LABELS } from "@myquicklist/api-client/constants/consumeTag";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { LIST_KIND } from "@myquicklist/api-client/constants/listKind";
import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import { OUTBOX_STATE } from "@myquicklist/api-client/constants/outbox";
import { entryChip, queuedChip } from "@myquicklist/api-client/utils/chipLabel";
import { isUnsaved } from "@myquicklist/api-client/utils/isUnsaved";
import { memo } from "react";
import { Text, View, type AccessibilityActionEvent, type TextStyle, type ViewStyle } from "react-native";
import { ENTRY_SHEET } from "../../constants/entrySheet";
import { ROW_ACTION } from "../../constants/rowAction";
import { TEST_IDS } from "../../constants/testIds";
import type { EntryRowContext } from "../../types/EntryRowContext";
import { quickPickLists } from "../../utils/quickPickLists";
import { rowAccessibilityActions } from "../../utils/rowAccessibilityActions";
import EntryChipButton from "./EntryChipButton";
import EntryDoneBox from "./EntryDoneBox";
import QuickPickRow from "./QuickPickRow";
import SwipeToDelete from "./SwipeToDelete";

interface EntryRowProps {
  entry: Entry;
  context: EntryRowContext;
}

/**
 * One note: its words, its chip (opens the screen's move sheet), the done box
 * on a checklist and the tag on a watch-and-listen list. Swipe left to delete.
 * Everything the buttons and the swipe do is also on the words' screen-reader
 * actions. Until the server has the note, its controls are disabled; one still
 * on the phone says so on its chip and can be deleted, nothing else. It holds
 * no state or requests of its own: the screen's actions and sheet serve every row.
 */
function EntryRow({ entry, context }: EntryRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const { lists, listsById, stalledIds, waitingStates, requestDelete, actions, openSheet } = context;
  const isQueued = waitingStates.get(entry.client_id) === OUTBOX_STATE.QUEUED;
  const chip = isQueued ? queuedChip() : entryChip(entry, listsById, stalledIds.has(entry.client_id));
  const unsaved = isUnsaved(entry);
  const kind = listsById.get(entry.list_id)?.kind;
  const isChecklist = kind === LIST_KIND.CHECKLIST;
  const isConsume = kind === LIST_KIND.CONSUME;
  const confirm = chip.action !== null && chip.action.kind === CHIP_ACTION.CONFIRM ? chip.action : null;
  const retry = chip.action !== null && chip.action.kind === CHIP_ACTION.RETRY ? chip.action : null;
  const quickPicks = isQueued || unsaved ? [] : quickPickLists(entry, lists, listsById, confirm === null ? null : confirm.listId);
  const isStalled = chip.tone === CHIP_TONE.STALLED;
  const tagLabel = entry.consume_tag === null ? ENTRY_COPY.addTag : CONSUME_TAG_LABELS[entry.consume_tag];
  const deleteEntry = () => requestDelete(entry.id);
  const openMove = () => openSheet(entry, ENTRY_SHEET.MOVE);
  const openTag = () => openSheet(entry, ENTRY_SHEET.TAG);
  const setDone = (done: boolean) => actions.setDone(entry.id, done);
  const pickList = (listId: string) => {
    if (listId !== entry.list_id) actions.move(entry.id, listId);
  };
  const retrySort = () => actions.retrySort(entry.id);
  const textStyle: TextStyle = entry.done
    ? { fontSize: fontSize.md, color: colors.mutedForeground, textDecorationLine: "line-through" }
    : { fontSize: fontSize.md, color: colors.foreground };
  // At a large text size the controls stack, so none is squeezed off the row.
  const controlsStyle: ViewStyle = isLargeText
    ? { flexDirection: "column", alignItems: "flex-start", gap: spacing.sm }
    : { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm };
  const accessibilityActions = rowAccessibilityActions({
    isUnsaved: unsaved,
    isQueued,
    confirmLabel: confirm === null ? null : confirm.ariaLabel,
    canRetry: retry !== null || isStalled,
    isChecklist,
    isConsume,
    isDone: entry.done,
  });

  function onAccessibilityAction(event: AccessibilityActionEvent): void {
    switch (event.nativeEvent.actionName) {
      case ROW_ACTION.MOVE:
        openMove();
        break;
      case ROW_ACTION.CONFIRM:
        if (confirm !== null) actions.move(entry.id, confirm.listId);
        break;
      case ROW_ACTION.RETRY:
        retrySort();
        break;
      case ROW_ACTION.DONE:
        setDone(!entry.done);
        break;
      case ROW_ACTION.TAG:
        openTag();
        break;
      case ROW_ACTION.DELETE:
        deleteEntry();
        break;
    }
  }

  return (
    <SwipeToDelete enabled={!unsaved || isQueued} onDelete={deleteEntry}>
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
        {isChecklist ? <EntryDoneBox disabled={unsaved} done={entry.done} onToggle={setDone} text={entry.text} /> : null}
        <View style={{ flex: 1, gap: spacing.xs }}>
          <Text accessibilityActions={accessibilityActions} onAccessibilityAction={onAccessibilityAction} style={textStyle} testID={TEST_IDS.entryText}>
            {entry.text}
          </Text>
          {quickPicks.length > 0 ? <QuickPickRow lists={quickPicks} onPick={pickList} /> : null}
          <View style={controlsStyle}>
            <EntryChipButton chip={chip} disabled={unsaved} onPress={openMove} />
            {confirm !== null ? (
              <ChipButton accessibilityLabel={confirm.ariaLabel} disabled={unsaved} label={confirm.label} onPress={() => actions.move(entry.id, confirm.listId)} />
            ) : null}
            {retry !== null ? (
              <LoadingButton isLoading={actions.retryingIds.has(entry.id)} loadingText={retry.label} onPress={retrySort} testID={TEST_IDS.chipAction} variant="ghost">
                {retry.label}
              </LoadingButton>
            ) : null}
            {isConsume ? (
              <View testID={TEST_IDS.entryTag}>
                <ChipButton accessibilityLabel={`${ENTRY_COPY.tagMenuLabel}: ${tagLabel}`} disabled={unsaved} label={tagLabel} onPress={openTag} />
              </View>
            ) : null}
          </View>
        </View>
      </View>
    </SwipeToDelete>
  );
}

export default memo(EntryRow);
