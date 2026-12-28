import { StyleSheet, Text, TextInput, useWindowDimensions, View } from "react-native";
import CharacterCounter from "./CharacterCounter";
import FieldError from "./FieldError";
import FieldLabel from "./FieldLabel";
import { FIELD_BORDER_TEST_ID } from "../constants/formField";
import { useTheme } from "../theme/useTheme";
import { formFieldInputStyle } from "../utils/formFieldInputStyle";
import { multilineFieldMinHeight } from "../utils/multilineFieldMinHeight";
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
  const theme = useTheme();
  const { colors, spacing, radius, fontSize } = theme;
  const { fontScale, height: windowHeight } = useWindowDimensions();

  return (
    <View style={[{ gap: spacing.xs }, style]}>
      <FieldLabel label={label} required={required} />
      <View style={{ justifyContent: "center" }}>
        <TextInput
          placeholderTextColor={colors.mutedForeground}
          {...inputProps}
          multiline={multiline}
          accessibilityLabel={requiredFieldLabel(accessibilityLabel ?? label, accessibilityLabel ? false : required, error)}
          accessibilityHint={accessibilityHint ?? hint}
          style={[
            formFieldInputStyle(theme, { isMultiline: multiline, hasTrailing: Boolean(trailing) }),
            inputStyle,
            multiline ? { minHeight: multilineFieldMinHeight(inputStyle, fontScale, windowHeight) } : null,
          ]}
        />
        {/* Drawn over the input rather than on it: Android paints its native underline across a bordered multi-line input. */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderWidth: 1, borderRadius: radius.md, borderColor: error ? colors.destructiveText : colors.inputBorder },
          ]}
          testID={FIELD_BORDER_TEST_ID}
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
