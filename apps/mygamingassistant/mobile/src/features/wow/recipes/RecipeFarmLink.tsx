import { FARM_TEXT } from "@mygamingassistant/api-client/wow/data/farm/farmConfig";
import { farmHref } from "@mygamingassistant/api-client/wow/lib/recipes/farmHref";
import type { RecipeEntry } from "@mygamingassistant/api-client/wow/types/recipes/recipeEntry";
import { useTheme } from "@platform/mobile";
import Pickaxe from "lucide-react-native/icons/pickaxe";
import { Text, View } from "react-native";
import { FARM_MESSAGES, FARM_TEST_IDS } from "../../../constants/wowFarm";
import LinkRow from "../shared/LinkRow";
import WowLink from "../shared/WowLink";

/** From an open recipe to where each of its materials drops. */
export default function RecipeFarmLink({ entry }: { entry: Pick<RecipeEntry, "key"> }) {
  const { colors, fontSize } = useTheme();
  return (
    <WowLink href={farmHref(entry)}>
      {(open) => (
        <View testID={FARM_TEST_IDS.recipeLink}>
          <LinkRow label={FARM_MESSAGES.recipeLinkLabel} leading={<Pickaxe color={colors.mutedForeground} size={fontSize.xl} />} onPress={open}>
            <Text style={{ fontSize: fontSize.md, color: colors.primary }}>{FARM_TEXT.rowLink}</Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FARM_TEXT.rowLinkHint}</Text>
          </LinkRow>
        </View>
      )}
    </WowLink>
  );
}
