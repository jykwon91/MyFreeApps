import type { BoardLeader } from "@mygamingassistant/api-client/wow/types/guild/boardLeader";
import type { LeaderboardBoard } from "@mygamingassistant/api-client/wow/types/guild/leaderboardBoard";
import { useTheme } from "@platform/mobile";
import { useRef, type ComponentRef } from "react";
import { ScrollView, Text, View } from "react-native";
import { GUILD_HOME_TEST_IDS, GUILD_TILE_GAP } from "../../../../constants/wowGuildHome";
import { useGuildTileWidth } from "../../../../hooks/useGuildTileWidth";
import { scrollSidewaysTo } from "../../../../utils/scrollSidewaysTo";
import GuildBoardTile from "./GuildBoardTile";

interface GuildBoardTileRowProps {
  /** The group's name ("PvP"). */
  name: string;
  tiles: readonly { board: LeaderboardBoard; leader: BoardLeader | null }[];
  /** The picked board's id. */
  picked: string;
  onPick: (id: string) => void;
}

/** One group of leaderboard tiles in a row that scrolls sideways, opened with the picked tile in view. */
export default function GuildBoardTileRow({ name, tiles, picked, onPick }: GuildBoardTileRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const tileWidth = useGuildTileWidth();
  const index = tiles.findIndex((tile) => tile.board.id === picked);
  const hasPlaced = useRef(false);

  /** Once the tiles have drawn, the picked one is brought into view, once. */
  function placePicked() {
    if (hasPlaced.current) return;
    hasPlaced.current = true;
    if (index <= 0) return;
    if (scrollRef.current) scrollSidewaysTo(scrollRef.current, index * (tileWidth + GUILD_TILE_GAP));
  }

  return (
    <View style={{ gap: spacing.xs }}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.xs, fontWeight: "700", color: colors.mutedForeground, textTransform: "uppercase" }}>{name}</Text>
      <ScrollView
        contentContainerStyle={{ gap: GUILD_TILE_GAP, paddingVertical: spacing.xs }}
        horizontal
        onContentSizeChange={placePicked}
        ref={scrollRef}
        showsHorizontalScrollIndicator={false}
        testID={GUILD_HOME_TEST_IDS.tileRow}
      >
        {tiles.map((tile) => (
          <GuildBoardTile board={tile.board} isOn={tile.board.id === picked} key={tile.board.id} leader={tile.leader} onPick={onPick} width={tileWidth} />
        ))}
      </ScrollView>
    </View>
  );
}
