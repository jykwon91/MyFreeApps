import { CHARACTER_COPY } from "@mygamingassistant/api-client/wow/data/character/characterCopy";
import type { CharacterStatLine } from "@mygamingassistant/api-client/wow/types/character/characterStatLine";
import { LabelValueRow, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

interface CharacterStatRowsProps {
  lines: readonly CharacterStatLine[];
  testID: string;
}

/** A boxed list of stats: label, number, and in green what gear adds. */
export default function CharacterStatRows({ lines, testID }: CharacterStatRowsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const tones = useWowToneColors();
  return (
    <View style={{ paddingHorizontal: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }} testID={testID}>
      {lines.map((stat, index) => (
        <View key={stat.label} style={{ paddingVertical: spacing.md, borderTopWidth: index === 0 ? 0 : 1, borderColor: colors.border }}>
          <LabelValueRow
            accessibilityLabel={stat.bonus ? `${stat.label}, ${stat.value}, ${stat.bonus} ${CHARACTER_COPY.bonusFrom}` : undefined}
            label={stat.label}
            tabularNums
            trailing={stat.bonus ? <Text style={{ fontSize: fontSize.sm, color: tones.success }}>({stat.bonus})</Text> : undefined}
            value={stat.value}
            valueWeight="600"
          />
        </View>
      ))}
    </View>
  );
}
