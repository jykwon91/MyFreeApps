import {
  RENTAL_ROI_DEFAULT_TARGET_PCT,
  RENTAL_ROI_TARGET_DEBOUNCE_MS,
} from "@mybookkeeper/api-client/constants/rentalRoi";
import { parseTypedTargetReturnPct } from "@mybookkeeper/api-client/utils/rentalRoi";
import { deviceDecimalSeparator, FIELD_PRESETS, FieldLabel, LoadingRegion, MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { ActivityIndicator, Text, TextInput, useWindowDimensions, View } from "react-native";
import { RENTAL_ROI_MESSAGES as MESSAGES, RENTAL_ROI_TARGET_INPUT_MIN_WIDTH } from "../../constants/rentalRoi";

export interface RentalRoiTargetInputProps {
  value: number;
  onChange: (pct: number) => void;
  isUpdating: boolean;
}

/**
 * Commits the typed return after a pause in typing (or on blur), clamped to
 * 0–100. Either decimal mark is read; text that isn't a number is named under
 * the field and never sent.
 */
export default function RentalRoiTargetInput({ value, onChange, isUpdating }: RentalRoiTargetInputProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();
  const [decimalSeparator] = useState(deviceDecimalSeparator);
  const shown = (pct: number) => String(pct).replace(".", decimalSeparator);
  const [draft, setDraft] = useState(() => shown(value));
  const [problem, setProblem] = useState<string>();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  function cancelPending() {
    if (timer.current !== null) clearTimeout(timer.current);
    timer.current = null;
  }

  useEffect(() => cancelPending, []);

  /** The committed return, or undefined (with the problem shown) when the text isn't a number. */
  function commit(text: string): number | undefined {
    const pct = parseTypedTargetReturnPct(text, decimalSeparator);
    setProblem(pct === undefined ? MESSAGES.targetInvalid(decimalSeparator) : undefined);
    if (pct !== undefined && pct !== value) onChange(pct);
    return pct;
  }

  function handleChange(text: string) {
    setDraft(text);
    cancelPending();
    timer.current = setTimeout(() => commit(text), RENTAL_ROI_TARGET_DEBOUNCE_MS);
  }

  function handleBlur() {
    cancelPending();
    const pct = commit(draft);
    if (pct !== undefined) setDraft(shown(pct));
  }

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
        <FieldLabel label={MESSAGES.targetLabel} size="sm" />
        <TextInput
          {...FIELD_PRESETS.decimal}
          accessibilityLabel={MESSAGES.targetLabel}
          accessibilityValue={{ text: draft, min: 0, max: 100, now: parseTypedTargetReturnPct(draft, decimalSeparator) ?? value }}
          editable
          onBlur={handleBlur}
          onChangeText={handleChange}
          placeholder={shown(RENTAL_ROI_DEFAULT_TARGET_PCT)}
          returnKeyType="done"
          selectTextOnFocus
          style={{
            backgroundColor: colors.background,
            borderColor: colors.inputBorder,
            borderRadius: 8,
            borderWidth: 1,
            color: colors.foreground,
            fontSize: fontSize.sm,
            minHeight: MIN_TOUCH_TARGET,
            paddingHorizontal: spacing.sm,
            minWidth: RENTAL_ROI_TARGET_INPUT_MIN_WIDTH * fontScale,
          }}
          testID="rental-roi-target-input"
          value={draft}
        />
        {isUpdating && (
          <LoadingRegion label={MESSAGES.updatingLabel} style={{ flexDirection: "row", alignItems: "center", gap: 4 }}>
            <ActivityIndicator color={colors.mutedForeground} size="small" />
            <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{MESSAGES.updatingLabel}</Text>
          </LoadingRegion>
        )}
      </View>
      {problem ? (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: fontSize.xs, color: colors.destructiveText }} testID="rental-roi-target-error">
          {problem}
        </Text>
      ) : null}
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{MESSAGES.basedOn}</Text>
    </View>
  );
}
