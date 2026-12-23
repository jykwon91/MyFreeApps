import { ADVISOR_COPY } from "@mygamingassistant/api-client/wow/data/advisor/advisorCopy";
import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { ADVISOR_TEST_IDS } from "../../../constants/wowAdvisor";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

/** The Advisor needs a selected character: where to choose one. */
export default function AdvisorNoCharacter() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View
      style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={ADVISOR_TEST_IDS.noCharacter}
    >
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{ADVISOR_COPY.noCharacter}</Text>
      <WowLink href={CHARACTER_PAGE_PATH}>{(open) => <TextLink label={ADVISOR_COPY.findCharacter} onPress={open} />}</WowLink>
    </View>
  );
}
