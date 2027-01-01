import type { LeaderboardEntry } from "@mygamingassistant/api-client/wow/types/guild/leaderboardEntry";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import GuildMemberName from "../GuildMemberName";

interface GuildDuelSideProps {
  entry: LeaderboardEntry;
}

/** One duellist: their name in class colour, and their number. */
export default function GuildDuelSide({ entry }: GuildDuelSideProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "space-between", gap: spacing.md }}>
      <View style={{ flex: 1 }}>
        <GuildMemberName member={entry.member} />
      </View>
      <Text style={{ fontSize: fontSize.xl, fontWeight: "800", color: colors.foreground }}>{entry.display}</Text>
    </View>
  );
}
