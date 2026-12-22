import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { QUESTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { myQuests } from "@mygamingassistant/api-client/wow/lib/guild/guildQuests";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildTitles } from "@mygamingassistant/api-client/wow/types/guild/guildTitles";
import { useTheme } from "@platform/mobile";
import Scroll from "lucide-react-native/icons/scroll";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GUILD_ICON_SIZES } from "../../../../constants/wowGuild";
import { GUILD_HOME_ICON_SIZES, GUILD_HOME_TEST_IDS } from "../../../../constants/wowGuildHome";
import TextLink from "../../shared/TextLink";
import WowLink from "../../shared/WowLink";
import GuildHallSection from "./GuildHallSection";
import GuildTitleMedallion from "../GuildTitleMedallion";

interface GuildQuestsProps {
  members: readonly GuildMember[];
  titles: GuildTitles;
  /** The viewer's character slug (`?me=`) as the link gave it; "" for none. */
  me: string;
  /** Whether `me` is on the roster. */
  isMember: boolean;
}

/** "Your quests": the viewer's three closest title steals; a nudge to look up a character without `?me=` or with one that isn't in this guild. */
export default function GuildQuests({ members, titles, me, isMember }: GuildQuestsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const quests = useMemo(() => myQuests(members, titles, me), [members, titles, me]);
  if (!isMember) {
    return (
      <View style={{ gap: spacing.xs, padding: spacing.md, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.inputBorder, backgroundColor: colors.card }} testID={GUILD_HOME_TEST_IDS.questsNudge}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{me ? QUESTS_COPY.unknown : QUESTS_COPY.nudge}</Text>
        <WowLink fallback={null} href={CHARACTER_PAGE_PATH}>
          {(open) => <TextLink label={QUESTS_COPY.nudgeLink} onPress={open} />}
        </WowLink>
      </View>
    );
  }
  return (
    <GuildHallSection
      icon={<Scroll color={colors.primary} importantForAccessibility="no" size={GUILD_HOME_ICON_SIZES.heading} />}
      note={QUESTS_COPY.note}
      testID={GUILD_HOME_TEST_IDS.quests}
      title={QUESTS_COPY.heading}
    >
      {quests.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{QUESTS_COPY.empty}</Text>
      ) : (
        <View accessibilityLabel={QUESTS_COPY.listLabel} accessibilityRole="list" style={{ gap: spacing.sm }}>
          {quests.map((quest) => (
            <View key={quest.title.boardId} style={{ flexDirection: "row", alignItems: "center", gap: spacing.md, paddingHorizontal: spacing.md, paddingVertical: spacing.sm, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border }} testID={GUILD_HOME_TEST_IDS.quest}>
              <GuildTitleMedallion icon={quest.title.icon} size={GUILD_ICON_SIZES.badgeMedallion} tier={quest.title.tier} />
              <Text style={{ flex: 1, fontSize: fontSize.sm, color: colors.foreground }}>{quest.text}</Text>
            </View>
          ))}
        </View>
      )}
    </GuildHallSection>
  );
}
