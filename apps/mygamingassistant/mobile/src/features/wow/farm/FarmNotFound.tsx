import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { RECIPES_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/recipes/recipesConfig";
import { useAnnouncement, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FARM_TEST_IDS } from "../../../constants/wowFarm";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** A link that names no recipe we list: it says so, and offers the recipe search. */
export default function FarmNotFound() {
  const { colors, spacing, fontSize } = useTheme();
  useAnnouncement(FARM_TEXT.notFound, "polite");
  return (
    <View style={{ gap: spacing.sm }} testID={FARM_TEST_IDS.notFound}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{FARM_TEXT.notFound}</Text>
      <WowLink href={RECIPES_PAGE_PATH}>{(open) => <TextLink label={FARM_TEXT.search} onPress={open} />}</WowLink>
    </View>
  );
}
