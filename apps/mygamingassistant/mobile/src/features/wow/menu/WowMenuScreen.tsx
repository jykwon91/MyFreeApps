import { useTheme } from "@platform/mobile";
import { ScrollView, Text, View } from "react-native";
import { SERVER_STATUS_PAGE_PATH, WOW_MENU_MESSAGES } from "../../../constants/wowMenu";
import { RAID_MENU_ROW } from "../../../constants/wowRaid";
import { builtWowSections, hasUnbuiltWowPages } from "../../../utils/wowMenu";
import WowScreenFooter from "../shared/WowScreenFooter";
import RaidLinkMenuRow from "./RaidLinkMenuRow";
import ServerStatusMenuRow from "./ServerStatusMenuRow";
import WowMenuRow from "./WowMenuRow";

/** The website's /wow-forever page: the WoW pages the app has, under the website's headings. It needs no request of its own. */
export default function WowMenuScreen() {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <ScrollView
      contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }}
      style={{ backgroundColor: colors.background }}
      testID="wow-menu"
    >
      {builtWowSections().map(({ category, features }) => (
        <View key={category.id}>
          <Text accessibilityRole="header" style={{ color: colors.mutedForeground, fontSize: fontSize.sm, fontWeight: "700", marginBottom: spacing.xs }}>
            {category.title}
          </Text>
          {features.map((feature) =>
            feature.path === SERVER_STATUS_PAGE_PATH ? <ServerStatusMenuRow feature={feature} key={feature.path} /> : <WowMenuRow feature={feature} key={feature.path} />,
          )}
          {category.id === RAID_MENU_ROW.category ? <RaidLinkMenuRow /> : null}
        </View>
      ))}
      {hasUnbuiltWowPages() ? <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{WOW_MENU_MESSAGES.moreComing}</Text> : null}
      <WowScreenFooter />
    </ScrollView>
  );
}
