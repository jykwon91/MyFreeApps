import { skillColors } from "@mygamingassistant/api-client/wow/crafting/craftRoute";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { SKILL_COLOR_LABEL, SKILL_COLOR_SWATCH } from "../../../constants/wowProfessions";

/** "Yellow 70 · Green 82 · Gray 95": where the recipe changes colour. The word carries it; the swatch is decoration. */
export default function SkillColorsLine({ recipe }: { recipe: Pick<CraftRecipe, "yellow" | "grey"> }) {
  const { colors, spacing, fontSize } = useTheme();
  const levels = skillColors(recipe);
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.md }}>
      {(["yellow", "green", "grey"] as const).map((key) => (
        <View accessible key={key} style={{ flexDirection: "row", alignItems: "center", gap: spacing.xs }}>
          <View accessibilityElementsHidden importantForAccessibility="no" style={{ width: 10, height: 10, borderRadius: 2, backgroundColor: SKILL_COLOR_SWATCH[key] }} />
          <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{`${SKILL_COLOR_LABEL[key]} ${levels[key]}`}</Text>
        </View>
      ))}
    </View>
  );
}
