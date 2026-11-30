import { DISCOVERY_SUGGESTIONS, DISCOVERY_SUGGESTIONS_LABEL } from "@myrecipes/api-client/constants/discovery";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import type { DiscoverySuggestionChipsProps } from "../../types/DiscoverySuggestionChipsProps";

/** Dishes to try, so Discover is never a dead end: before a search, or after one found nothing. */
export default function DiscoverySuggestionChips({ onSuggestion }: DiscoverySuggestionChipsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();

  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: spacing.sm }}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{DISCOVERY_SUGGESTIONS_LABEL}</Text>
      {DISCOVERY_SUGGESTIONS.map((suggestion) => (
        <Pressable
          accessibilityHint="Searches the web for this dish"
          accessibilityRole="button"
          key={suggestion}
          onPress={() => onSuggestion(suggestion)}
          style={({ pressed }) => ({
            minHeight: MIN_TOUCH_TARGET,
            justifyContent: "center",
            paddingHorizontal: spacing.md,
            borderWidth: 1,
            borderRadius: radius.full,
            borderColor: colors.border,
            backgroundColor: pressed ? colors.muted : colors.card,
          })}
        >
          <Text style={{ color: colors.foreground, fontSize: fontSize.sm }}>{suggestion}</Text>
        </Pressable>
      ))}
    </View>
  );
}
