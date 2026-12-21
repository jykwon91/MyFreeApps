import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { itemSourceText } from "@mygamingassistant/api-client/wow/lib/compare/itemSourceText";
import { isEditedFromGameFiles } from "@mygamingassistant/api-client/wow/lib/itemNumbers";
import type { CompareItem } from "@mygamingassistant/api-client/wow/types/compareItem";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_TEST_IDS } from "../../../constants/wowCompare";

interface CompareItemSourceProps {
  item: CompareItem;
  /** The earlier card holding the same game-file item, if any. */
  sameAsPosition: number | null;
  onReset: () => void;
}

/** Where the card's numbers came from; for a game-file item, whether they've been edited since, with a way back. */
export default function CompareItemSource({ item, sameAsPosition, onReset }: CompareItemSourceProps) {
  const { colors, spacing, fontSize } = useTheme();
  const line = [itemSourceText(item), sameAsPosition === null ? "" : COMPARE_COPY.sameAsItem(sameAsPosition)].filter(Boolean).join(COMPARE_COPY.detailSeparator);
  return (
    <View style={{ gap: spacing.xs }} testID={COMPARE_TEST_IDS.sourceNote}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{line}</Text>
      {item.source === "database" ? <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{COMPARE_COPY.gameFilesMayDiffer}</Text> : null}
      {isEditedFromGameFiles(item) ? (
        <LoadingButton onPress={onReset} testID={COMPARE_TEST_IDS.resetToGameFiles} variant="secondary">
          {COMPARE_COPY.resetToGameFiles}
        </LoadingButton>
      ) : null}
    </View>
  );
}
