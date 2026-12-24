import { RAID_CREDIT_LINKS, RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { useOpenLink, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import TextLink from "../shared/TextLink";

/** The icons' and banners' credit, which their licence (CC BY 3.0) asks for. */
export default function RaidCredits() {
  const { colors, spacing, fontSize } = useTheme();
  const openLink = useOpenLink();
  return (
    <View>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
        {RAID_PAGE_COPY.creditsPrefix} {RAID_CREDIT_LINKS.icons.label} {RAID_PAGE_COPY.creditsMiddle} {RAID_CREDIT_LINKS.licence.label}
        {RAID_PAGE_COPY.creditsSuffix}
      </Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", columnGap: spacing.lg }}>
        {Object.values(RAID_CREDIT_LINKS).map((link) => (
          <TextLink isSmall key={link.url} label={link.label} onPress={() => void openLink(link.url)} />
        ))}
      </View>
    </View>
  );
}
