import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { simAssumedText } from "@mygamingassistant/api-client/wow/lib/guild/sim/simAssumedText";
import type { SimAssumedEffect } from "@mygamingassistant/api-client/wow/types/guild/sim/simAssumedEffect";
import { useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import GuildHelpFold from "./GuildHelpFold";

interface GuildHelpAssumedProps {
  /** Says that something is assumed, and about what; it is the fold's line. */
  summary: string;
  foldKey: string;
  gained: readonly SimAssumedEffect[];
  lost?: readonly SimAssumedEffect[];
}

/** What a simulated number takes for granted: which effect, what was assumed and where that comes from. */
export default function GuildHelpAssumed({ summary, foldKey, gained, lost = [] }: GuildHelpAssumedProps) {
  const { colors, spacing, fontSize } = useTheme();
  if (gained.length === 0 && lost.length === 0) return null;
  const entries = [
    ...gained.map((effect) => ({ effect, note: "" })),
    ...lost.map((effect) => ({ effect, note: ` (${GUILD_SIM_TEXT.assumedLost})` })),
  ];
  return (
    <GuildHelpFold foldKey={foldKey} label={summary}>
      <View style={{ gap: spacing.sm, paddingLeft: spacing.sm }}>
        {entries.map(({ effect, note }) => (
          <View key={`${note}-${effect.slot}-${effect.rule}-${effect.text}`}>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>
              <Text style={{ fontWeight: "600", color: colors.foreground }}>{effect.source}</Text>
              {note}: “{effect.text}”
            </Text>
            <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{simAssumedText(effect.assumption)}</Text>
          </View>
        ))}
      </View>
    </GuildHelpFold>
  );
}
