import { SKILL_COLOR_STYLE } from "@mygamingassistant/api-client/wow/data/professions/gathering/skillColorStyle";
import type { SkillColor } from "@mygamingassistant/api-client/wow/types/gathering/skillColor";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_SWATCH_SIZE, SKILL_COLOR_TONE } from "../../../constants/wowGathering";
import { useWowToneColors } from "../../../hooks/useWowToneColors";

/** A node's colour at your skill: a swatch and its word (the word carries it). */
export default function SkillColorTag({ color }: { color: SkillColor }) {
  const { spacing, fontSize, colors } = useTheme();
  const tones = useWowToneColors();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: GATHERING_SWATCH_SIZE, height: GATHERING_SWATCH_SIZE, borderRadius: 2, backgroundColor: tones[SKILL_COLOR_TONE[color]] }} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{SKILL_COLOR_STYLE[color].label}</Text>
    </View>
  );
}
