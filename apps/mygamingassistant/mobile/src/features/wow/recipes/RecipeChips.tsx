import { Chip } from "@platform/mobile";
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
  if (!sourceUnknown && !spec) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      {spec ? <Chip label={RECIPES_MESSAGES.specOnly(spec)} /> : null}
      {sourceUnknown ? <Chip label={RECIPES_MESSAGES.sourceUnknown} /> : null}
    </View>
  );
}
