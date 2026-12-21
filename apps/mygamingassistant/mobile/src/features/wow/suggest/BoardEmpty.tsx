import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";

interface BoardEmptyProps {
  /** "filtered": nothing matches these filters; "none": the board has nothing at all yet. */
  variant: "none" | "filtered";
  onClearFilters: () => void;
  onWriteIdea: () => void;
}

/** The board with no stories to show, and the one thing to do about it. */
export default function BoardEmpty({ variant, onClearFilters, onWriteIdea }: BoardEmptyProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const isFiltered = variant === "filtered";
  return (
    <View style={{ gap: spacing.md, padding: spacing.lg, alignItems: "center", borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.border }} testID={SUGGEST_TEST_IDS.empty}>
      <Text style={{ fontSize: fontSize.sm, textAlign: "center", color: colors.mutedForeground }}>{isFiltered ? SUGGEST_UI.noMatches : SUGGEST_UI.nothingYet}</Text>
      <LoadingButton onPress={isFiltered ? onClearFilters : onWriteIdea} variant="secondary">
        {isFiltered ? SUGGEST_UI.clearFilters : SUGGEST_UI.writeIdea}
      </LoadingButton>
    </View>
  );
}
