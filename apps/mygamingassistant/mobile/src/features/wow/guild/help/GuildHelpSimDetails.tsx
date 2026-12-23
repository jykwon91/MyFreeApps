import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { formatShortDay } from "@mygamingassistant/api-client/wow/lib/guild/formatShortDay";
import { simAssumptions } from "@mygamingassistant/api-client/wow/lib/guild/sim/simAssumptions";
import { simSourceNames } from "@mygamingassistant/api-client/wow/lib/guild/sim/simSourceNames";
import type { GuildMatchSim } from "@mygamingassistant/api-client/wow/types/guild/sim/guildMatchSim";
import { useTheme, useToneColor } from "@platform/mobile";
import { Text, View } from "react-native";
import GuildHelpAssumed from "./GuildHelpAssumed";

interface GuildHelpSimDetailsProps {
  sim: GuildMatchSim;
  needs: string | null;
  foldKey: string;
}

/** What a simulated option took for granted or left out, and when it was computed. */
export default function GuildHelpSimDetails({ sim, needs, foldKey }: GuildHelpSimDetailsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const leftOut = [
    ...sim.notCounted.gained.map((effect) => ({ label: GUILD_SIM_TEXT.notCounted, effect })),
    ...sim.notCounted.lost.map((effect) => ({ label: GUILD_SIM_TEXT.notCountedLost, effect })),
  ];
  const { gained, lost } = sim.notCounted.assumed;
  const warning = useToneColor("warning")?.foreground ?? colors.foreground;
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  return (
    <View style={{ gap: spacing.xs }}>
      {simAssumptions(sim.notCounted.assumptions, needs).map((assumption) => (
        <Text key={assumption} style={small}>
          {GUILD_SIM_TEXT.assumes}: {assumption}
        </Text>
      ))}
      <GuildHelpAssumed foldKey={`${foldKey}:assumed`} gained={gained} lost={lost} summary={GUILD_SIM_TEXT.assumedByChange(simSourceNames([...gained, ...lost]))} />
      {leftOut.map(({ label, effect }) => (
        <Text key={`${label}-${effect.source}-${effect.text}`} style={{ fontSize: fontSize.sm, color: warning }}>
          {label}: {effect.source}, {effect.text}
        </Text>
      ))}
      <Text style={small}>{GUILD_SIM_TEXT.simulatedOn(formatShortDay(sim.computedAt.slice(0, 10)))}</Text>
    </View>
  );
}
