import { useRef, type ComponentRef } from "react";
import { Keyboard, Pressable, Text, TextInput, View } from "react-native";
import CharacterCounter from "./CharacterCounter";
import { MIN_TOUCH_TARGET } from "../theme/touchTarget";
import { useTheme } from "../theme/useTheme";
import type { SearchFieldProps } from "../types/SearchFieldProps";

export default function SearchField({
  value,
  onChangeText,
  onClear,
  placeholder,
  accessibilityHint,
  accessibilityLabel,
  onSubmit,
  maxLength,
  counter,
  editable = true,
  autoFocus = false,
}: SearchFieldProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const input = useRef<ComponentRef<typeof TextInput>>(null);

  // A field being typed in keeps the cursor, ready for the next search, as a search bar's clear button leaves it;
  // clearing one that wasn't doesn't open the keyboard.
  function clear(): void {
    const wasFocused = input.current?.isFocused() ?? false;
    onClear();
    if (wasFocused) input.current?.focus();
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          borderWidth: 1,
          borderRadius: radius.md,
          borderColor: colors.inputBorder,
          backgroundColor: colors.card,
        }}
      >
        <TextInput
          accessibilityHint={accessibilityHint}
          accessibilityLabel={accessibilityLabel}
          autoCapitalize="none"
          autoFocus={autoFocus}
          autoCorrect={false}
          editable={editable}
          maxLength={maxLength}
          onChangeText={onChangeText}
          onSubmitEditing={onSubmit ?? Keyboard.dismiss}
          placeholder={placeholder}
          placeholderTextColor={colors.mutedForeground}
          ref={input}
          returnKeyType="search"
          style={{
            flex: 1,
            minHeight: MIN_TOUCH_TARGET,
            paddingHorizontal: spacing.md,
            color: colors.foreground,
            fontSize: fontSize.md,
          }}
          value={value}
        />
        {value && editable ? (
          <Pressable
            accessibilityLabel="Clear search"
            accessibilityRole="button"
            onPress={clear}
            style={{
              minWidth: MIN_TOUCH_TARGET,
              minHeight: MIN_TOUCH_TARGET,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: colors.mutedForeground, fontSize: fontSize.md }}>✕</Text>
          </Pressable>
        ) : null}
      </View>
      {counter ? <CharacterCounter counter={counter} /> : null}
    </View>
  );
}
