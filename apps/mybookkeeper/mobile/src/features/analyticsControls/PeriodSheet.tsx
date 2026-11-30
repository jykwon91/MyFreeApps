import { isValidPropertyPnlRange } from "@mybookkeeper/api-client/utils/propertyPnlRange";
import { LoadingButton, MIN_TOUCH_TARGET, OptionRow, PinnedBar, ScrollWithPinnedBar, SheetModal, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Pressable, Text, View } from "react-native";
import { isoFromDate } from "../../lib/localDate";
import type { PeriodSheetProps } from "../../types/PeriodSheetProps";
import CustomRangeFields from "../transactions/CustomRangeFields";

/** Pick a named period or hand-picked dates. Mounted only while open, so its choice starts from what's applied and Close discards it. */
export default function PeriodSheet<K extends string>({ choices, selection, today, messages, onApply, onClose }: PeriodSheetProps<K>) {
  const { colors, spacing, fontSize } = useTheme();
  const [draft, setDraft] = useState(selection);
  const isCustom = draft.key === null;
  const todayIso = isoFromDate(today);
  const customRange = draft.range ?? { since: todayIso, until: todayIso };

  const bar = (
    <PinnedBar
      bottomSpacing={spacing.lg}
      style={{ paddingHorizontal: spacing.lg, paddingTop: spacing.lg, borderTopWidth: 1, borderTopColor: colors.border }}
    >
      <LoadingButton disabled={draft.range !== null && !isValidPropertyPnlRange(draft.range)} onPress={() => onApply(draft)}>
        {messages.showResults}
      </LoadingButton>
    </PinnedBar>
  );

  return (
    <SheetModal isOpen onRequestClose={onClose}>
      <View style={{ flexDirection: "row", alignItems: "center", paddingLeft: spacing.lg, paddingTop: spacing.sm }}>
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.lg, fontWeight: "600", color: colors.foreground }}>
          {messages.periodSheetTitle}
        </Text>
        <Pressable accessibilityRole="button" onPress={onClose} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingHorizontal: spacing.lg }}>
          <Text style={{ fontSize: fontSize.md, color: colors.primary }}>{messages.close}</Text>
        </Pressable>
      </View>
      <ScrollWithPinnedBar bar={bar}>
        {choices.map((choice) => (
          <OptionRow isSelected={draft.key === choice.key} key={choice.key} label={choice.label} onPress={() => setDraft({ key: choice.key, range: choice.range })} />
        ))}
        <OptionRow isSelected={isCustom} label={messages.customRange} onPress={() => setDraft({ key: null, range: customRange })} />
        {isCustom ? (
          <CustomRangeFields
            endDate={customRange.until}
            onChange={({ startDate, endDate }) => setDraft({ key: null, range: { since: startDate, until: endDate } })}
            startDate={customRange.since}
          />
        ) : null}
      </ScrollWithPinnedBar>
    </SheetModal>
  );
}
