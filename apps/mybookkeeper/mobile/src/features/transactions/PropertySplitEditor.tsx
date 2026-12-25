import { PROPERTY_SPLIT_LABELS as L } from "@mybookkeeper/api-client/constants/propertySplitLabels";
import { MIN_SPLIT_PROPERTIES } from "@mybookkeeper/api-client/constants/propertySplitLimits";
import type { PropertySplitDraftRow } from "@mybookkeeper/api-client/types/transaction/PropertySplitDraftRow";
import { amountToCents } from "@mybookkeeper/api-client/utils/amountToCents";
import { checkDraft, draftFromSplits, draftShares, draftStatus, draftStatusKind, evenDraft } from "@mybookkeeper/api-client/utils/propertySplit";
import { deviceDecimalSeparator, FIELD_PRESETS, FormField, LoadingButton, SwitchRow, useAnnouncement, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text, View } from "react-native";
import { PROPERTY_SPLIT_MESSAGES } from "../../constants/propertySplit";
import type { PropertySplitEditorProps } from "../../types/PropertySplitEditorProps";

/** Tick the properties sharing the transaction and give each its amount, or split it evenly. */
export default function PropertySplitEditor({ amount, properties, splits, isSaving, onSave, onCancel }: PropertySplitEditorProps) {
  const { colors, spacing, fontSize } = useTheme();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const totalCents = amountToCents(amount);
  const [rows, setRows] = useState<PropertySplitDraftRow[]>(() =>
    draftFromSplits(properties.map((property) => property.id), splits, decimalSeparator),
  );
  const check = checkDraft(rows, totalCents, decimalSeparator);
  const tooFew = check.includedCount < MIN_SPLIT_PROPERTIES;
  const isProblem = !check.canSave && !tooFew;
  const status = draftStatus(check, amount);
  const statusKind = draftStatusKind(check);
  // The status carries the running amount, so it's spoken when its kind changes, not on every keystroke.
  const [spoken, setSpoken] = useState({ kind: statusKind, status });
  if (spoken.kind !== statusKind) setSpoken({ kind: statusKind, status });
  useAnnouncement(spoken.status, "polite", { onChangeOnly: true });

  function updateRow(propertyId: string, change: Partial<PropertySplitDraftRow>): void {
    setRows((current) => current.map((row) => (row.property_id === propertyId ? { ...row, ...change } : row)));
  }

  function save(): void {
    if (check.canSave) onSave({ shares: draftShares(rows, decimalSeparator) });
  }

  return (
    <View style={{ gap: spacing.md }} testID="property-split-editor">
      {rows.map((row) => {
        const name = properties.find((property) => property.id === row.property_id)?.name ?? "";
        return (
          <View key={row.property_id} style={{ gap: spacing.xs }}>
            <SwitchRow
              disabled={isSaving}
              label={L.includeAria(name)}
              onValueChange={(included) => updateRow(row.property_id, { included, amount: included ? row.amount : "" })}
              value={row.included}
            />
            {row.included ? (
              <FormField
                {...FIELD_PRESETS.decimal}
                accessibilityLabel={L.shareAmountAria(name)}
                editable={!isSaving}
                label={PROPERTY_SPLIT_MESSAGES.amountLabel}
                onChangeText={(text) => updateRow(row.property_id, { amount: text })}
                placeholder={`0${decimalSeparator}00`}
                value={row.amount}
              />
            ) : null}
          </View>
        );
      })}
      <Text
        accessibilityRole="text"
        style={{ fontSize: fontSize.sm, color: isProblem ? colors.destructiveText : colors.mutedForeground }}
      >
        {status}
      </Text>
      <LoadingButton disabled={isSaving || tooFew} onPress={() => setRows(evenDraft(rows, totalCents, decimalSeparator))} variant="secondary">
        {L.splitEvenly}
      </LoadingButton>
      <LoadingButton disabled={!check.canSave} isLoading={isSaving} loadingText={L.saving} onPress={save}>
        {L.save}
      </LoadingButton>
      <LoadingButton disabled={isSaving} onPress={onCancel} variant="ghost">
        {L.cancel}
      </LoadingButton>
    </View>
  );
}
