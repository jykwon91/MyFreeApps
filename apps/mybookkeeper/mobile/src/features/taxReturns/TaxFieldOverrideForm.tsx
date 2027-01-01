import { taxFieldEditText, taxFieldOverrideProblems, parseTaxFieldOverride } from "@mybookkeeper/api-client/utils/taxFieldOverride";
import type { FieldOverrideProblems } from "@mybookkeeper/api-client/types/tax/FieldOverrideProblems";
import type { TaxFormField } from "@mybookkeeper/api-client/types/tax/TaxFormField";
import { formatTaxFieldValue } from "@mybookkeeper/api-client/utils/formatTaxFieldValue";
import { TAX_FIELD_LIMITS } from "@mybookkeeper/api-client/constants/taxFieldLimits";
import { characterCount } from "@platform/core/utils/characterCount";
import { Banner, deviceDecimalSeparator, FIELD_PRESETS, FormField, KeyboardAwareScroll, LoadingButton, SegmentedControl, useDiscardPrompt, useFieldChain, useTheme } from "@platform/mobile";
import { useState } from "react";
import { Text } from "react-native";
import { TAX_FIELD_OVERRIDE_ACTION, TAX_FIELD_OVERRIDE_MESSAGES as MESSAGES, TAX_FIELD_OVERRIDE_YES_NO } from "../../constants/taxFieldOverride";
import type { TaxFieldOverrideAction } from "../../types/TaxFieldOverrideAction";
import { useOverrideTaxField } from "./useOverrideTaxField";

/** Changes one field's value by hand, with the reason it's being changed. */
export default function TaxFieldOverrideForm({ returnId, field }: { returnId: string; field: TaxFormField }) {
  const { colors, spacing, fontSize } = useTheme();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const [initial] = useState(() => taxFieldEditText(field, decimalSeparator));
  const [text, setText] = useState(initial);
  const [reason, setReason] = useState("");
  const [problems, setProblems] = useState<FieldOverrideProblems>({});
  const { save, isBusy, isLeaving, failure } = useOverrideTaxField(returnId);
  const [action, setAction] = useState<TaxFieldOverrideAction | null>(null);
  const locked = isBusy || isLeaving;
  const isBoolean = field.type === "boolean";
  const canClear = !isBoolean && field.value !== null;
  const fields = useFieldChain([!isBoolean && "value", "reason"]);

  useDiscardPrompt((text !== initial || reason !== "") && !isLeaving, isBusy);

  /** `clear` sends "no value" on purpose; otherwise a blank number is unreadable, never silently empty. */
  function submit(clear: boolean): void {
    const found = taxFieldOverrideProblems(field.type, clear ? "" : text, reason, clear, decimalSeparator);
    setProblems(found);
    if (Object.keys(found).length > 0) return;
    const override = parseTaxFieldOverride(field.type, clear ? "" : text, clear, decimalSeparator);
    if (!override) return;
    setAction(clear ? TAX_FIELD_OVERRIDE_ACTION.clear : TAX_FIELD_OVERRIDE_ACTION.save);
    void save({ fieldId: field.id, reason, ...override });
  }

  return (
    <KeyboardAwareScroll contentContainerStyle={{ gap: spacing.lg, padding: spacing.lg }} contentInsetAdjustmentBehavior="automatic" keyboardShouldPersistTaps="handled">
      {failure ? <Banner message={failure} /> : null}
      <Text accessibilityRole="header" style={{ fontSize: fontSize.lg, fontWeight: "700", color: colors.foreground }}>
        {field.label}
      </Text>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${MESSAGES.currentValue}: ${formatTaxFieldValue(field)}`}</Text>
      {isBoolean ? (
        <SegmentedControl accessibilityLabel={MESSAGES.booleanLabel} onChange={(value) => !locked && setText(value)} segments={TAX_FIELD_OVERRIDE_YES_NO} value={text === "true" ? "true" : "false"} />
      ) : (
        <FormField
          {...fields.field("value")}
          editable={!locked}
          error={problems.number}
          keyboardType={field.type === "numeric" ? FIELD_PRESETS.signedDecimal.keyboardType : "default"}
          label={MESSAGES.valueLabel}
          counter={field.type === "text" ? characterCount(text, TAX_FIELD_LIMITS.textMaxLength) : undefined}
          maxLength={field.type === "text" ? TAX_FIELD_LIMITS.textMaxLength : undefined}
          onChangeText={(value) => {
            setText(value);
            setProblems((current) => ({ ...current, number: undefined }));
          }}
          placeholder={field.type === "numeric" ? MESSAGES.amountPlaceholder : undefined}
          value={text}
        />
      )}
      <FormField
        {...fields.target("reason")}
        editable={!locked}
        error={problems.reason}
        hint={MESSAGES.reasonHint}
        label={MESSAGES.reasonLabel}
        multiline
        onChangeText={(value) => {
          setReason(value);
          setProblems((current) => ({ ...current, reason: undefined }));
        }}
        required
        value={reason}
      />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.recalculateNote}</Text>
      <LoadingButton disabled={locked} isLoading={isBusy && action === TAX_FIELD_OVERRIDE_ACTION.save} loadingText={MESSAGES.saving} onPress={() => submit(false)}>
        {MESSAGES.save}
      </LoadingButton>
      {canClear ? (
        <LoadingButton disabled={locked} isLoading={isBusy && action === TAX_FIELD_OVERRIDE_ACTION.clear} loadingText={MESSAGES.clearing} onPress={() => submit(true)} variant="secondary">
          {MESSAGES.clear}
        </LoadingButton>
      ) : null}
    </KeyboardAwareScroll>
  );
}
