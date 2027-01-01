import { HOT_RACES_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { hotRaces } from "@mygamingassistant/api-client/wow/lib/guild/guildHotRaces";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitles } from "@mygamingassistant/api-client/wow/types/guild/guildTitles";
import { useTheme } from "@platform/mobile";
import Flame from "lucide-react-native/icons/flame";
import { useMemo } from "react";
import { View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import GuildDuelCard from "./GuildDuelCard";
import GuildHallSection from "./GuildHallSection";

interface GuildHotRacesProps {
  members: readonly GuildMember[];
  /** The awarded titles: a race names the title at stake only when that board's title was given out. */
  titles: GuildTitles;
}

/** The closest fights for first place, as duel cards; nothing at all when no board has a close race. */
export default function GuildHotRaces({ members, titles }: GuildHotRacesProps) {
  const { spacing } = useTheme();
  const races = useMemo(() => hotRaces(members), [members]);
  if (races.length === 0) return null;
  return (
    <GuildHallSection
      icon={<Flame color={GUILD_HOME_COLORS.race} importantForAccessibility="no" size={GUILD_HOME_ICON_SIZES.heading} />}
      note={HOT_RACES_COPY.note}
      testID={GUILD_HOME_TEST_IDS.hotRaces}
      title={HOT_RACES_COPY.heading}
    >
      <View accessibilityLabel={HOT_RACES_COPY.listLabel} accessibilityRole="list" style={{ gap: spacing.md }}>
        {races.map((race) => (
          <GuildDuelCard key={race.board.id} race={race} stake={titles.awarded.find((title) => title.boardId === race.board.id)?.title ?? null} />
        ))}
      </View>
    </GuildHallSection>
  );
}
