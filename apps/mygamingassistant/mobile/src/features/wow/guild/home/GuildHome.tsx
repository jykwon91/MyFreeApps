import { useLeaderboardParams } from "@mygamingassistant/api-client/wow/hooks/useLeaderboardParams";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import type { GuildTitles } from "@mygamingassistant/api-client/wow/types/guild/guildTitles";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import GuildArena from "./GuildArena";
import GuildHeroes from "./GuildHeroes";
import GuildHotRaces from "./GuildHotRaces";
import GuildQuests from "./GuildQuests";
import GuildShoutout from "./GuildShoutout";

interface GuildHomeProps {
  guild: GuildResponse;
  titles: GuildTitles;
  /** When the guild last loaded, for the board that loads on its own to refresh with it. */
  guildLoadedAt: number;
}

/** The Home tab: a member's shout-out, the Arena, this week's heroes, the viewer's quests (`?me=`) and the hot races. */
export default function GuildHome({ guild, titles, guildLoadedAt }: GuildHomeProps) {
  const { spacing } = useTheme();
  const { board, me, setBoard } = useLeaderboardParams(guild.members);
  // The Arena highlights a character that is on the roster; a link naming anyone else highlights no one.
  const isMember = guild.members.some((member) => member.slug === me);
  const viewer = isMember ? me : "";
  return (
    <View style={{ gap: spacing.lg }} testID={GUILD_HOME_TEST_IDS.home}>
      <GuildShoutout members={guild.members} />
      <GuildArena board={board} gainsWindowDays={guild.gains_window_days} guildLoadedAt={guildLoadedAt} me={viewer} members={guild.members} onBoard={setBoard} slug={guild.slug} />
      <GuildHeroes gainsWindowDays={guild.gains_window_days} members={guild.members} />
      <GuildQuests isMember={isMember} me={me} members={guild.members} titles={titles} />
      <GuildHotRaces members={guild.members} titles={titles} />
    </View>
  );
}
