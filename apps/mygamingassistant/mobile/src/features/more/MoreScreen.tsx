import { AppVersion, MoreMenuGroups, ThemeSettings, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { WEB_BASE_URL } from "../../constants/api";
import { MORE_MENU } from "../../constants/moreMenu";

export default function MoreScreen() {
  const { colors, spacing } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} style={{ backgroundColor: colors.background }}>
      <MoreMenuGroups groups={MORE_MENU} webBaseUrl={WEB_BASE_URL} />
      <ThemeSettings />
      <AppVersion />
    </ScrollView>
  );
}
