import type { ItemQuality } from "@mygamingassistant/api-client/wow/data/itemSlots";
import { recipeHref } from "@mygamingassistant/api-client/wow/lib/recipes/recipeHref";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import { useWowQualityColors } from "../../../hooks/useWowQualityColors";
import GameIcon from "../shared/GameIcon";
import WowLink from "../shared/WowLink";

interface RecipeNameLinkProps {
  name: string;
  profession: RecipeProfession;
  icon: WowIcon | null;
  /** The recipe's own name where it differs from the one shown: the link opens that one on the Recipes screen. */
  linkName?: string;
  /** What the recipe makes' quality: colours the name as the website does, underlined so it still reads as a link. */
  quality?: ItemQuality;
}

/** A recipe's icon and name; the name opens the recipe on the Recipes screen once the app has it, and is plain text until then. */
export default function RecipeNameLink({ name, profession, icon, linkName = name, quality }: RecipeNameLinkProps) {
  const { colors, spacing, fontSize } = useTheme();
  const qualityColors = useWowQualityColors();
  const qualityColor = quality === undefined ? undefined : qualityColors[quality];
  const label = <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: qualityColor ?? colors.foreground }}>{name}</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
      <GameIcon icon={icon} kind="recipe" size={PROFESSION_ICON_SIZE} />
      <WowLink fallback={label} href={recipeHref({ name: linkName, profession })}>
        {(open) => (
          <Pressable accessibilityRole="link" onPress={open} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", flexShrink: 1 }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: qualityColor ?? colors.primary, textDecorationLine: qualityColor ? "underline" : "none" }}>{name}</Text>
          </Pressable>
        )}
      </WowLink>
    </View>
  );
}
