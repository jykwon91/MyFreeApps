import { COMPARE_COPY } from "@mygamingassistant/api-client/wow/data/compare/compareCopy";
import { QUALITY_LABELS } from "@mygamingassistant/api-client/wow/data/itemQualityStyles";
import { describeClientItem } from "@mygamingassistant/api-client/wow/lib/describeClientItem";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { COMPARE_ICON_SIZE, COMPARE_TEST_IDS } from "../../../constants/wowCompare";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

interface ComparePickedItemProps {
  record: ClientItem;
  onChange: () => void;
}

/** The item picked from the game files, with a way back to the search. */
export default function ComparePickedItem({ record, onChange }: ComparePickedItemProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.muted }} testID={COMPARE_TEST_IDS.picked}>
      <ItemNameWithIcon itemId={record.id} name={record.name} size={COMPARE_ICON_SIZE} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{[QUALITY_LABELS[record.quality], describeClientItem(record)].join(COMPARE_COPY.detailSeparator)}</Text>
      <LoadingButton onPress={onChange} variant="secondary">
        {COMPARE_COPY.changeItem}
      </LoadingButton>
    </View>
  );
}
