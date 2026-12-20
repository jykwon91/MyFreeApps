import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RECIPES_MESSAGES } from "../../../constants/wowRecipes";

interface RecipeChipsProps {
  /** Forever added the recipe and nothing teaches it yet. */
  sourceUnknown: boolean;
  /** "Armorsmith": only that specialization can learn it. */
  spec: string | null;
}

/** "Armorsmith only" and "Source unknown", in words. Nothing when neither applies. */
export default function RecipeChips({ sourceUnknown, spec }: RecipeChipsProps) {
  const { spacing } = useTheme();
  if (!sourceUnknown && !spec) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }}>
      {spec ? <Chip label={RECIPES_MESSAGES.specOnly(spec)} /> : null}
      {sourceUnknown ? <Chip label={RECIPES_MESSAGES.sourceUnknown} /> : null}
    </View>
  );
}
