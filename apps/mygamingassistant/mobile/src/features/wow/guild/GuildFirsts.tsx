import { FINISHED_RACES } from "@mygamingassistant/api-client/wow/data/guild/finishedRaces";
import { FIRSTS_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHallCopy";
import { guildFirsts } from "@mygamingassistant/api-client/wow/lib/guild/guildFirsts";
import type { GuildMember } from "@mygamingassistant/api-client/wow/types/guild/guildMember";
import type { GuildMilestone } from "@mygamingassistant/api-client/wow/types/guild/guildMilestone";
import { useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GuildFirstCard from "./GuildFirstCard";

interface GuildFirstsProps {
  milestones: readonly GuildMilestone[];
  members: readonly GuildMember[];
}

/** The Firsts tab: a card for every milestone someone reached first (and the Race to 60), then the goals nobody has reached yet. */
export default function GuildFirsts({ milestones, members }: GuildFirstsProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const { claimed, unclaimed } = useMemo(() => guildFirsts(milestones, members, FINISHED_RACES, new Date()), [milestones, members]);
  return (
    <View style={{ gap: spacing.md }} testID={GUILD_TEST_IDS.firsts}>
      <View style={{ gap: spacing.xs }}>
        <Text accessibilityRole="header" style={{ fontSize: fontSize.xl, fontWeight: "800", color: colors.foreground }}>{FIRSTS_COPY.heading}</Text>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{FIRSTS_COPY.tagline}</Text>
      </View>
      {claimed.length === 0 ? (
        <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{FIRSTS_COPY.none}</Text>
      ) : (
        <View accessibilityLabel={FIRSTS_COPY.listLabel} style={{ gap: spacing.md }}>
          {claimed.map((first) => (
            <GuildFirstCard first={first} key={first.id} />
          ))}
        </View>
      )}
      {unclaimed.length > 0 ? (
        <View style={{ gap: spacing.sm }}>
          <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>{FIRSTS_COPY.unclaimedHeading}</Text>
          <View accessibilityLabel={FIRSTS_COPY.unclaimedLabel} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
            {unclaimed.map((goal) => (
              <Text key={goal} style={{ fontSize: fontSize.sm, color: colors.mutedForeground, borderWidth: 1, borderStyle: "dashed", borderColor: colors.inputBorder, borderRadius: radius.full, paddingVertical: spacing.xs, paddingHorizontal: spacing.md }}>
                {goal}
              </Text>
            ))}
          </View>
        </View>
      ) : null}
      <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }}>{FIRSTS_COPY.note}</Text>
    </View>
  );
}
