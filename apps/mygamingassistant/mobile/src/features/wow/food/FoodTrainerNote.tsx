import { PROFESSION } from "@mygamingassistant/api-client/wow/data/professions/professionTypes";
import { professionGuideHref } from "@mygamingassistant/api-client/wow/lib/character/characterProfessions";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { FOOD_MESSAGES } from "../../../constants/wowFood";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** A recipe a trainer teaches, and, once the app has the Cooking guide, a link to find one. */
export default function FoodTrainerNote() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.xs }}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{FOOD_MESSAGES.trainerTeaches}</Text>
      <WowLink href={professionGuideHref(PROFESSION.cooking, 0)}>{(open) => <TextLink label={FOOD_MESSAGES.findTrainer} onPress={open} />}</WowLink>
    </View>
  );
}
