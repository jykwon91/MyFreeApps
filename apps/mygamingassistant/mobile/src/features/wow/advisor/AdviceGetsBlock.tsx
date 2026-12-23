import type { AdviceGets } from "@mygamingassistant/api-client/wow/types/advisor/adviceGets";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_CARD_ICON_SIZE, ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import ItemNameWithIcon from "../items/ItemNameWithIcon";

/** The item the card is about, with its icon; the name opens the item's stats and effect text as the game shows them. */
export default function AdviceGetsBlock({ gets }: { gets: AdviceGets }) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }} testID={ADVISOR_TEST_IDS.gets}>
      <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{`${gets.label}:`}</Text>
      <ItemNameWithIcon itemId={gets.itemId} name={gets.name} size={ADVISOR_CARD_ICON_SIZE} />
    </View>
  );
}
