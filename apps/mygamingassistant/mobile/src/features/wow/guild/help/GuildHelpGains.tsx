import { isSmallGain } from "@mygamingassistant/api-client/wow/lib/guild/isSmallGain";
import { simGains } from "@mygamingassistant/api-client/wow/lib/guild/sim/simGains";
import { upgradeGainLabel } from "@mygamingassistant/api-client/wow/lib/guild/upgradeGainLabel";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import type { GuildMatch } from "@mygamingassistant/api-client/wow/types/guild/guildMatch";
import { Chip, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_HELP_GAIN_TONE, GUILD_TEST_IDS } from "../../../../constants/wowGuild";

/** What an option gains over the worn item: the stat points a quick pick is worth, or each simulated number with its trade-off. */
export default function GuildHelpGains({ match }: { match: GuildMatch }) {
  const { spacing } = useTheme();
  const { upgrade, sim } = match;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.xs }} testID={GUILD_TEST_IDS.helpGain}>
      {upgrade ? <Chip label={upgradeGainLabel(upgrade)} tone={isSmallGain(upgrade) ? "neutral" : "success"} /> : null}
      {sim?.verdict === "trade_off" ? <Chip label={GUILD_SIM_TEXT.tradeOff} tone="warning" /> : null}
      {sim ? simGains(sim.metrics, sim.verdict).map((gain) => <Chip key={gain.text} label={gain.text} tone={GUILD_HELP_GAIN_TONE[gain.outcome]} />) : null}
    </View>
  );
}
