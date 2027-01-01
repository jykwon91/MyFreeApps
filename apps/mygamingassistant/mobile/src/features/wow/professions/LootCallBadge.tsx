import { LOOT_CALL_LABEL, type LootCall } from "@mygamingassistant/api-client/wow/data/professions/crafting/disenchantOrSell";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";

/** What to do with an item, as a small label next to the kind of item. */
export default function LootCallBadge({ call }: { call: LootCall }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ alignSelf: "flex-start", borderWidth: 1, borderRadius: radius.sm, borderColor: colors.border, paddingHorizontal: spacing.sm, paddingVertical: spacing.xs }}>
      <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{LOOT_CALL_LABEL[call]}</Text>
    </View>
  );
}
