import { RESISTANCE_LABELS } from "@mygamingassistant/api-client/wow/data/character/characterStatsConfig";
import { formatWhole } from "@mygamingassistant/api-client/wow/lib/character/formatWhole";
import type { CharacterResistances as Resistances } from "@mygamingassistant/api-client/wow/types/character/characterResistances";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { CHARACTER_MESSAGES, CHARACTER_RESISTANCE_MIN_WIDTH, CHARACTER_TEST_IDS } from "../../../constants/wowCharacter";

/** Total resistance to each school, in the game pane's order. */
export default function CharacterResistances({ resistances }: { resistances: Resistances }) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      accessibilityLabel={CHARACTER_MESSAGES.resistances}
      style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.xs, rowGap: spacing.sm, padding: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={CHARACTER_TEST_IDS.resistances}
    >
      {RESISTANCE_LABELS.map(([key, label]) => (
        <View accessibilityLabel={CHARACTER_MESSAGES.resistance(label, formatWhole(resistances[key]))} accessible key={key} style={{ flexGrow: 1, minWidth: CHARACTER_RESISTANCE_MIN_WIDTH, alignItems: "center", gap: spacing.xs }}>
          <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{label}</Text>
          <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{formatWhole(resistances[key])}</Text>
        </View>
      ))}
    </View>
  );
}
