import { placeLabel } from "@mygamingassistant/api-client/wow/lib/guild/leaderboardNotes";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_HOME_ICON_SIZES, GUILD_MEDAL_COLORS } from "../../../../constants/wowGuildHome";

interface GuildRankMedalProps {
  rank: number;
  tied: boolean;
}

/** A rank as a medal (gold, silver, bronze for 1-3, a plain badge after); a screen reader hears "2nd place (tied)". */
export default function GuildRankMedal({ rank, tied }: GuildRankMedalProps) {
  const { colors, fontSize } = useTheme();
  const medal = GUILD_MEDAL_COLORS[rank];
  const size = GUILD_HOME_ICON_SIZES.medal;
  return (
    <View
      accessibilityLabel={placeLabel(rank, tied)}
      accessible
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 2, borderColor: medal?.ring ?? "transparent", backgroundColor: medal?.fill ?? colors.muted, alignItems: "center", justifyContent: "center" }}
    >
      <Text style={{ fontSize: fontSize.sm, fontWeight: "700", color: medal?.text ?? colors.foreground }}>{rank}</Text>
    </View>
  );
}
