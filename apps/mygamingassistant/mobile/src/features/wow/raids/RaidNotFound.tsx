import { RAID_PAGE_COPY } from "@mygamingassistant/api-client/wow/data/raidPageCopy";
import { NOT_FOUND_MESSAGE } from "@mygamingassistant/api-client/wow/lib/raidPageError";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useNavigation, useRouter, type Href } from "expo-router";
import { Text, View } from "react-native";
import { RAID_MESSAGES, RAID_TEST_IDS, RAIDS_ENTRY_PATH, RAIDS_ENTRY_ROUTE } from "../../../constants/wowRaid";

/** No raid at this link: mistyped, deleted, never posted, or not a raid's link at all. It goes back to the field when that is where the person came from, else replaces itself with the field. */
export default function RaidNotFound({ isBadLink }: { isBadLink: boolean }) {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const navigation = useNavigation();
  function openAnother() {
    const hasEntry = navigation.getState()?.routes.some((route) => route.name === RAIDS_ENTRY_ROUTE);
    if (hasEntry) router.dismissTo(RAIDS_ENTRY_PATH as Href);
    else router.replace(RAIDS_ENTRY_PATH as Href);
  }
  return (
    <View style={{ gap: spacing.md }} testID={RAID_TEST_IDS.notFound}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "600", color: colors.foreground }}>
        {RAID_PAGE_COPY.notFoundTitle}
      </Text>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{isBadLink ? RAID_MESSAGES.invalidLink : NOT_FOUND_MESSAGE}</Text>
      <LoadingButton onPress={openAnother} variant="secondary">
        {RAID_MESSAGES.openAnother}
      </LoadingButton>
    </View>
  );
}
