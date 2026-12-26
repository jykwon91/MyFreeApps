import { Text, TextInput, useWindowDimensions, View } from "react-native";
import CharacterCounter from "./CharacterCounter";
import FieldError from "./FieldError";
import FieldLabel from "./FieldLabel";
import { MULTILINE_FIELD_MIN_HEIGHT } from "../constants/multilineField";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import { requiredFieldLabel } from "../utils/requiredFieldLabel";
import type { FormFieldProps } from "../types/FormFieldProps";

export default function FormField({
  label,
  error,
  hint,
  counter,
  isCounterOver,
  required = false,
  trailing,
  style,
  inputStyle,
  accessibilityLabel,
  accessibilityHint,
  multiline = false,
  ...inputProps
}: FormFieldProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { fontScale } = useWindowDimensions();

  return (
    <View style={[{ gap: spacing.xs }, style]}>
      <FieldLabel label={label} required={required} />
      {/* The border is on this wrapper, not the input: Android draws its native underline across the bottom of a bordered multiline input. */}
      <View
        style={{
          justifyContent: "center",
          borderWidth: 1,
          borderRadius: radius.md,
          borderColor: error ? colors.destructiveText : colors.inputBorder,
        }}
      >
        <TextInput
          placeholderTextColor={colors.mutedForeground}
          {...inputProps}
          multiline={multiline}
          accessibilityLabel={requiredFieldLabel(accessibilityLabel ?? label, accessibilityLabel ? false : required, error)}
          accessibilityHint={accessibilityHint ?? hint}
          style={[
            {
              minHeight: multiline ? MULTILINE_FIELD_MIN_HEIGHT * Math.max(1, fontScale) : MIN_TOUCH_TARGET,
              ...(multiline ? { paddingTop: spacing.md, textAlignVertical: "top" as const } : null),
              paddingHorizontal: spacing.md,
              paddingRight: trailing ? MIN_TOUCH_TARGET + spacing.md : spacing.md,
              color: colors.foreground,
              fontSize: fontSize.md,
            },
            inputStyle,
          ]}
        />
        {trailing ? <View style={{ position: "absolute", right: 0 }}>{trailing}</View> : null}
      </View>
      {error ? (
        <FieldError message={error} name={accessibilityLabel ?? label} size="xs" />
      ) : hint ? (
        <Text style={{ color: colors.mutedForeground, fontSize: fontSize.xs }}>{hint}</Text>
      ) : null}
      {counter ? <CharacterCounter counter={counter} isOver={isCounterOver ?? error !== undefined} /> : null}
    </View>
  );
}
