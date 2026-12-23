import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { GUILD_HELP_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildHelpPhoneCopy";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { GUILD_SIM_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildSimConfig";
import { memberFullName } from "@mygamingassistant/api-client/wow/lib/guild/guildMembers";
import { guildWaitText } from "@mygamingassistant/api-client/wow/lib/guild/guildWait";
import type { GuildHelpData } from "@mygamingassistant/api-client/wow/types/guild/guildHelpData";
import type { GuildHelpFilters } from "@mygamingassistant/api-client/wow/types/guild/guildHelpFilters";
import { Banner, SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import GuildHelpFold from "./GuildHelpFold";
import GuildHelpNotes from "./GuildHelpNotes";

interface GuildHelpStatusProps {
  help: GuildHelpData;
  filters: GuildHelpFilters;
  /** The Resistance fights view: how the upgrades are ranked, their notes and the made-by line are about the other view. */
  isResist?: boolean;
}

/** What sits between the filters and the cards: how the ranking works, a wait after a 429, what failed while the cards on screen are from before, the simulation notes, and who the made-by list is for. */
export default function GuildHelpStatus({ help, filters, isResist = false }: GuildHelpStatusProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { mode, forSlug } = filters;
  const { members, crafter, sim, slots, failures, retrying, msLeft } = help;
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  // A first failure leaves quick picks (or, in the fights, nothing to rank); a failed refresh leaves cards ranked by the last read.
  function simProblemText(): string {
    if (help.isSimLoaded) return GUILD_HELP_PHONE_COPY.simRefreshProblem;
    return isResist ? GUILD_RESIST_PHONE_COPY.simProblem : GUILD_SIM_TEXT.problem;
  }
  return (
    <View style={{ gap: spacing.sm }}>
      {isResist ? null : (
        <GuildHelpFold foldKey="ranked" label={GUILD_HELP_PHONE_COPY.rankedSummary}>
          <Text style={small}>
            {GUILD_HELP_TEXT.weightsNote[mode]}
            {sim.simulated.size > 0 ? ` ${GUILD_SIM_TEXT.explainer}` : ""}
          </Text>
        </GuildHelpFold>
      )}
      {msLeft > 0 ? (
        <Text style={small} testID={GUILD_TEST_IDS.helpHeld}>
          {GUILD_HELP_PHONE_COPY.held(guildWaitText(msLeft))}
        </Text>
      ) : null}
      {failures.help ? (
        <View testID={GUILD_TEST_IDS.helpProblem}>
          <SectionError isRetrying={retrying.help} message={GUILD_HELP_PHONE_COPY.refreshProblem} onRetry={help.retry} retryLabel={GUILD_NOTICE_COPY.retry} retryingLabel={GUILD_NOTICE_COPY.retrying} />
        </View>
      ) : null}
      {failures.sim ? (
        <View testID={GUILD_TEST_IDS.helpSimProblem}>
          <Banner actions={[{ label: retrying.sim ? GUILD_SIM_TEXT.retrying : GUILD_SIM_TEXT.retry, onPress: help.retry, disabled: retrying.sim }]} message={simProblemText()} tone="warning" />
        </View>
      ) : null}
      {isResist ? null : <GuildHelpNotes members={members} notes={forSlug === null ? slots.notes : slots.notes.filter((note) => note.slug === forSlug)} />}
      {crafter && !isResist && help.picks.length > 0 ? (
        <Text style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }} testID={GUILD_TEST_IDS.helpMadeBy}>
          {GUILD_HELP_TEXT.madeBySummary(memberFullName(crafter), help.helped)}
        </Text>
      ) : null}
    </View>
  );
}
