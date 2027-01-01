import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_BAR } from "../../../../constants/wowGuildHome";

interface GuildLeaderboardBarProps {
  /** The bar's width, in percent. */
  percent: number;
}

/** A thin bar of a member's number against the leader's (decoration: the number itself is beside it). */
export default function GuildLeaderboardBar({ percent }: GuildLeaderboardBarProps) {
  const { colors, radius } = useTheme();
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ height: GUILD_BAR.height, borderRadius: radius.full, overflow: "hidden", backgroundColor: colors.muted }}>
      <View style={{ width: `${percent}%`, height: "100%", borderRadius: radius.full, backgroundColor: colors.primary }} />
    </View>
  );
}
