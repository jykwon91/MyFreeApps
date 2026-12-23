import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import type { ResistFight } from "@mygamingassistant/api-client/wow/types/guild/sim/resistFight";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import BulletLine from "../../shared/BulletLine";
import GuildHelpFold from "./GuildHelpFold";

interface GuildResistFightProps {
  fight: ResistFight;
  /** What is known about which raids are open on Forever. */
  forever: string;
}

/** The boss fight a school is judged in: who and where, why it counts, what the boss casts, and (folded) where each number comes from. */
export default function GuildResistFight({ fight, forever }: GuildResistFightProps) {
  const { colors, spacing, fontSize } = useTheme();
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  return (
    <View style={{ gap: spacing.xs }} testID={GUILD_TEST_IDS.resistFight}>
      <Text accessibilityRole="header" style={{ fontSize: fontSize.md, fontWeight: "700", color: colors.foreground }}>
        {GUILD_RESIST_TEXT.fight(fight.boss, fight.raid)}
      </Text>
      <Text style={small}>{fight.why}</Text>
      {fight.hits.map((hit) => (
        <BulletLine key={hit.spellId} text={GUILD_RESIST_TEXT.hitLine(hit.name, hit.min, hit.max, hit.who === "tank")} />
      ))}
      <Text style={small}>{forever}</Text>
      <GuildHelpFold foldKey={`resist:${fight.school}:sources`} label={GUILD_RESIST_TEXT.sources}>
        <View style={{ gap: spacing.xs }}>
          {fight.hits.map((hit) => (
            <BulletLine isMuted key={hit.spellId} size="sm" text={GUILD_RESIST_TEXT.sourceLine(hit.name, hit.source, hit.cadence)} />
          ))}
          {fight.notes.map((note) => (
            <BulletLine isMuted key={note} size="sm" text={note} />
          ))}
        </View>
      </GuildHelpFold>
    </View>
  );
}
