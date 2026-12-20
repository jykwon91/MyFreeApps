import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GATHERING_SWATCH_SIZE } from "../../../constants/wowGathering";
import { SKILL_COLOR_LABEL, SKILL_COLOR_SWATCH } from "../../../constants/wowProfessions";

const COLOR_ORDER = ["orange", "yellow", "green", "grey"] as const;

interface SkillColorsLineProps {
  /** The skill each colour starts at; a colour left out (a recipe has no orange) is not listed. */
  levels: { readonly [Key in (typeof COLOR_ORDER)[number]]?: number };
}

/** "Yellow 70 · Green 82 · Gray 95": where a recipe or node changes colour. The word carries it; the swatch is decoration. */
export default function SkillColorsLine({ levels }: SkillColorsLineProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
      {COLOR_ORDER.map((key) => {
        const level = levels[key];
        if (level === undefined) return null;
        return (
          <View accessible key={key} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
            <View
              accessibilityElementsHidden
              importantForAccessibility="no"
              style={{ width: GATHERING_SWATCH_SIZE, height: GATHERING_SWATCH_SIZE, borderRadius: 2, backgroundColor: SKILL_COLOR_SWATCH[key] }}
            />
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${SKILL_COLOR_LABEL[key]} ${level}`}</Text>
          </View>
        );
      })}
    </View>
  );
}
