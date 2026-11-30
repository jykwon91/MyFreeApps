import { DISCOVERY_EMPTY_COPY, DISCOVERY_INTRO } from "@myrecipes/api-client/constants/discovery";
import { EmptyState, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { DiscoverySuggestionChipsProps } from "../../types/DiscoverySuggestionChipsProps";
import DiscoverySuggestionChips from "./DiscoverySuggestionChips";

/** Before the first search: what Discover does, and dishes to try so it's never a dead end. */
export default function DiscoverIdle({ onSuggestion }: DiscoverySuggestionChipsProps) {
  const { colors, spacing, fontSize } = useTheme();

  return (
    <View style={{ gap: spacing.md }}>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{DISCOVERY_INTRO}</Text>
      <DiscoverySuggestionChips onSuggestion={onSuggestion} />
      <EmptyState body={DISCOVERY_EMPTY_COPY.body} heading={DISCOVERY_EMPTY_COPY.heading} />
    </View>
  );
}
