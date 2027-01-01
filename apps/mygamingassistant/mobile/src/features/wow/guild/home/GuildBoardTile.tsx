import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { isFactionBoard } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import type { BoardLeader } from "@mygamingassistant/api-client/wow/types/guild/boardLeader";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";
import { useTheme } from "@platform/mobile";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import Trophy from "lucide-react-native/icons/trophy";
import { Pressable, Text, View } from "react-native";
import { PRESSED_OPACITY } from "../../../../constants/wowFade";
import { GUILD_HOME_COLORS, GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS, GUILD_TINT } from "../../../../constants/wowGuildHome";
import { useMemberClassColor } from "../../../../hooks/useMemberClassColor";

interface GuildBoardTileProps {
  board: LeaderboardBoard;
  leader: BoardLeader | null;
  isOn: boolean;
  /** Set by the row so the next tile peeks. */
  width: number;
  onPick: (id: string) => void;
}

/** One leaderboard as a button: its name, and who leads it. */
export default function GuildBoardTile({ board, leader, isOn, width, onPick }: GuildBoardTileProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const classColor = useMemberClassColor(leader?.entry.member.class_name ?? null);
  const copy = LEADERBOARD_COPY.tiles;
  const tied = leader && leader.tiedWith > 0 ? copy.tied(leader.tiedWith) : null;
  const nobody = isFactionBoard(board) ? copy.faction : copy.nobody;
  const spoken = leader ? [board.label, memberFullName(leader.entry.member), tied, leader.entry.display] : [board.label, nobody];
  return (
    <Pressable
      accessibilityLabel={spoken.filter(Boolean).join(", ")}
      accessibilityRole="button"
      accessibilityState={{ selected: isOn }}
      onPress={() => onPick(board.id)}
      style={({ pressed }) => ({
        width,
        gap: spacing.xs,
        justifyContent: "space-between",
        padding: spacing.md,
        borderWidth: 2,
        borderRadius: radius.md,
        borderColor: isOn ? GUILD_HOME_COLORS.gold : colors.border,
        backgroundColor: isOn ? `${GUILD_HOME_COLORS.gold}${GUILD_TINT.soft}` : colors.card,
        opacity: pressed ? PRESSED_OPACITY : 1,
      })}
      testID={GUILD_HOME_TEST_IDS.tile}
    >
      <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden style={{ gap: spacing.xs }}>
        <View style={{ flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between", gap: spacing.xs }}>
          <Text style={{ flex: 1, fontSize: fontSize.sm, fontWeight: "600", color: colors.foreground }}>{board.label}</Text>
          <ChevronRight color={colors.mutedForeground} size={GUILD_HOME_ICON_SIZES.chevron} />
        </View>
        {leader ? (
          <View style={{ flexDirection: "row", alignItems: "center", flexWrap: "wrap", columnGap: spacing.xs }}>
            <Trophy color={GUILD_HOME_COLORS.gold} size={GUILD_HOME_ICON_SIZES.trophy} />
            <Text style={{ flexShrink: 1, fontSize: fontSize.xs, fontWeight: "500", color: classColor }}>{memberFullName(leader.entry.member)}</Text>
            {tied ? <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{tied}</Text> : null}
            <Text style={{ fontSize: fontSize.xs, fontWeight: "700", color: colors.foreground }}>{leader.entry.display}</Text>
          </View>
        ) : (
          <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{nobody}</Text>
        )}
      </View>
    </Pressable>
  );
}
