import { DISCOVERY_NO_RESULTS_COPY } from "@myrecipes/api-client/constants/discovery";
import { EmptyState, useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { DiscoverNoResultsProps } from "../../types/DiscoverNoResultsProps";
import DiscoverySuggestionChips from "./DiscoverySuggestionChips";

/** A search that found nothing: says so, and offers dishes to try instead, as the website does. */
export default function DiscoverNoResults({ query, onSuggestion }: DiscoverNoResultsProps) {
  const { spacing } = useTheme();

  return (
    <View style={{ gap: spacing.md }}>
      <DiscoverySuggestionChips onSuggestion={onSuggestion} />
      <EmptyState body={DISCOVERY_NO_RESULTS_COPY.body} heading={DISCOVERY_NO_RESULTS_COPY.heading(query)} />
    </View>
  );
}
