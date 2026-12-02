import { AppVersion, MoreMenuGroups, ThemeSettings, useTheme } from "@platform/mobile";
import { ScrollView } from "react-native";
import { MORE_MENU } from "../../constants/moreMenu";

export default function MoreScreen() {
  const { colors, spacing } = useTheme();
  return (
    <ScrollView contentContainerStyle={{ padding: spacing.lg, gap: spacing.lg }} style={{ backgroundColor: colors.background }}>
      <MoreMenuGroups groups={MORE_MENU} />
      <ThemeSettings />
      <AppVersion />
    </ScrollView>
  );
}
