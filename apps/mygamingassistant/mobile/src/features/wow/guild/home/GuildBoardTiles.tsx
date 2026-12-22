import { LEADERBOARD_COPY } from "@mygamingassistant/api-client/wow/data/guild/leaderboardConfig";
import { boardGroups, boardLeader } from "@mygamingassistant/api-client/wow/lib/guild/guildLeaderboards";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import GuildBoardTileRow from "./GuildBoardTileRow";

interface GuildBoardTilesProps {
  members: readonly GuildMember[];
  /** The picked board's id. */
  picked: string;
  onPick: (id: string) => void;
}

/** Every leaderboard at once, grouped by category, each tile naming its leader. */
export default function GuildBoardTiles({ members, picked, onPick }: GuildBoardTilesProps) {
  const { colors, spacing, fontSize } = useTheme();
  const groups = useMemo(
    () => boardGroups().map(([name, boards]) => [name, boards.map((board) => ({ board, leader: boardLeader(members, board) }))] as const),
    [members],
  );
  return (
    <View style={{ gap: spacing.sm }} testID={GUILD_HOME_TEST_IDS.tiles}>
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{LEADERBOARD_COPY.tiles.hint}</Text>
      {groups.map(([name, tiles]) => (
        <GuildBoardTileRow key={name} name={name} onPick={onPick} picked={picked} tiles={tiles} />
      ))}
    </View>
  );
}
