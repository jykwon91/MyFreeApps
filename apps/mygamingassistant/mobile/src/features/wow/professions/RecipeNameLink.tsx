import { recipeHref } from "@mygamingassistant/api-client/wow/lib/recipes/recipeHref";
import type { WowIcon } from "@mygamingassistant/api-client/wow/types/icons/wowIcon";
import type { RecipeProfession } from "@mygamingassistant/api-client/wow/types/recipes/recipeProfession";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { Pressable, Text, View } from "react-native";
import { PROFESSION_ICON_SIZE } from "../../../constants/wowProfessions";
import GameIcon from "../shared/GameIcon";
import WowLink from "../shared/WowLink";

interface RecipeNameLinkProps {
  name: string;
  profession: RecipeProfession;
  icon: WowIcon | null;
}

/** A recipe's icon and name; the name opens the recipe on the Recipes screen once the app has it, and is plain text until then. */
export default function RecipeNameLink({ name, profession, icon }: RecipeNameLinkProps) {
  const { colors, spacing, fontSize } = useTheme();
  const label = <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }}>{name}</Text>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm, flexShrink: 1 }}>
      <GameIcon icon={icon} kind="recipe" size={PROFESSION_ICON_SIZE} />
      <WowLink fallback={label} href={recipeHref({ name, profession })}>
        {(open) => (
          <Pressable accessibilityRole="link" onPress={open} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", flexShrink: 1 }}>
            <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.primary }}>{name}</Text>
          </Pressable>
        )}
      </WowLink>
    </View>
  );
}
