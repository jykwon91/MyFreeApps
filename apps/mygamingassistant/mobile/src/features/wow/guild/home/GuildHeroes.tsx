import { HEROES_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { weeklyHeroes } from "@mygamingassistant/api-client/wow/lib/guild/guildHeroes";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import { useTheme } from "@platform/mobile";
import Crown from "lucide-react-native/icons/crown";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GUILD_HOME_COLORS, GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import GuildHallSection from "./GuildHallSection";
import GuildHeroCard from "./GuildHeroCard";

interface GuildHeroesProps {
  members: readonly GuildMember[];
  /** The gains window (the guild response's `gains_window_days`): a rolling window, not a weekly reset. */
  gainsWindowDays: number;
}

/** This week's heroes: the leader of each gains board, as cards one under the other. */
export default function GuildHeroes({ members, gainsWindowDays }: GuildHeroesProps) {
  const { spacing, fontSize, colors } = useTheme();
  const heroes = useMemo(() => weeklyHeroes(members), [members]);
  return (
    <GuildHallSection
      icon={<Crown color={GUILD_HOME_COLORS.goldDeep} importantForAccessibility="no" size={GUILD_HOME_ICON_SIZES.heading} />}
      note={HEROES_COPY.window(gainsWindowDays)}
      testID={GUILD_HOME_TEST_IDS.heroes}
      title={HEROES_COPY.heading}
    >
      {heroes.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{HEROES_COPY.empty}</Text>
      ) : (
        <View accessibilityLabel={HEROES_COPY.listLabel} accessibilityRole="list" style={{ gap: spacing.md }}>
          {heroes.map((hero) => (
            <GuildHeroCard hero={hero} key={hero.board.id} />
          ))}
        </View>
      )}
    </GuildHallSection>
  );
}
