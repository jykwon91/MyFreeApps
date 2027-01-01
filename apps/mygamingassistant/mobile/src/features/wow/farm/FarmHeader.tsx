import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { itemIcon } from "@mygamingassistant/api-client/wow/lib/icons/wowIconLookup";
import { farmRecipeSkillText } from "@mygamingassistant/api-client/wow/lib/farm/farmText";
import { recipeHref } from "@mygamingassistant/api-client/wow/lib/recipes/recipeHref";
import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FARM_RECIPE_ICON_SIZE, FARM_TEST_IDS } from "../../../constants/wowFarm";
import GameIcon from "../shared/GameIcon";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface FarmHeaderProps {
  entry: RecipeEntry;
  icons: WowIconFile | null;
}

/** Which recipe the page is for, with its icon, profession and skill, and the way back to it. */
export default function FarmHeader({ entry, icons }: FarmHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const icon = entry.icon ?? (entry.makes && icons ? itemIcon(entry.makes.id, icons) : null);
  return (
    <View style={{ gap: spacing.xs }} testID={FARM_TEST_IDS.header}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: spacing.sm }}>
        <GameIcon icon={icon} kind="recipe" size={FARM_RECIPE_ICON_SIZE} />
        <Text accessibilityRole="header" style={{ flex: 1, fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
          {entry.name}
        </Text>
      </View>
      <Text style={{ fontSize: fontSize.md, color: colors.mutedForeground }}>{farmRecipeSkillText(entry)}</Text>
      <WowLink href={recipeHref(entry)} isBackToBelow>{(open) => <TextLink label={FARM_TEXT.back} onPress={open} />}</WowLink>
    </View>
  );
}
