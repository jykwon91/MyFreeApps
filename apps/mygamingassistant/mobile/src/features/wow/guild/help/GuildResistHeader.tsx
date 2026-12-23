import { GUILD_RESIST_TEXT, RESIST_SCHOOL_LABELS, RESIST_SCHOOLS } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { MAX_LEVEL } from "@mygamingassistant/api-client/wow/data/levelCap";
import { resistFightBySchool } from "@mygamingassistant/api-client/wow/lib/guild/sim/resistFightBySchool";
import type { ResistRoute } from "@mygamingassistant/api-client/wow/types/guild/sim/resistRoute";
import type { RetryableLoad } from "@mygamingassistant/api-client/wow/types/shared/retryableLoad";
import type { ResistFights } from "@mygamingassistant/api-client/wow/types/guild/sim/resistFights";
import type { SimResistSchool } from "@mygamingassistant/api-client/wow/types/guild/sim/simResistSchool";
import { SectionError, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import GuildHelpChipGroup from "./GuildHelpChipGroup";
import GuildResistAbout from "./GuildResistAbout";
import GuildResistFight from "./GuildResistFight";
import GuildResistFightSkeleton from "./GuildResistFightSkeleton";

const SCHOOL_OPTIONS = RESIST_SCHOOLS.map((school) => ({ value: school, label: RESIST_SCHOOL_LABELS[school] }));

interface GuildResistHeaderProps {
  route: ResistRoute;
  onSchool: (school: SimResistSchool) => void;
  fights: RetryableLoad<ResistFights>;
  /** A link asked for PvP, which these fights are not. */
  wasPvpLink: boolean;
}

/** What the Resistance fights view shows above its cards: what it is, the school chips (always there: the schools are known without the file), then the fight and what the numbers assume once the file is in. */
export default function GuildResistHeader({ route, onSchool, fights, wasPvpLink }: GuildResistHeaderProps) {
  const { colors, spacing, fontSize } = useTheme();
  const fightsBySchool = useMemo(() => (fights.status === "ready" ? resistFightBySchool(fights.data) : null), [fights]);
  const small = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  const notes = [wasPvpLink ? GUILD_RESIST_PHONE_COPY.pveOnly : null, route.unknownSchool === null ? null : GUILD_RESIST_PHONE_COPY.unknownSchool(route.unknownSchool, RESIST_SCHOOL_LABELS[route.school])].filter((note): note is string => note !== null);
  return (
    <View style={{ gap: spacing.md }}>
      <Text style={small}>{GUILD_RESIST_PHONE_COPY.intro(MAX_LEVEL)}</Text>
      <GuildHelpChipGroup
        chipLabel={(label) => GUILD_RESIST_PHONE_COPY.schoolAccessibility(GUILD_RESIST_TEXT.schoolLabel, label)}
        groupLabel={GUILD_RESIST_TEXT.schoolLabel}
        onPick={onSchool}
        options={SCHOOL_OPTIONS}
        testID={GUILD_TEST_IDS.resistSchools}
        value={route.school}
      />
      {notes.map((note) => (
        <Text key={note} style={small} testID={GUILD_TEST_IDS.resistNote}>
          {note}
        </Text>
      ))}
      {fights.status === "loading" ? <GuildResistFightSkeleton /> : null}
      {fights.status === "error" ? (
        <View testID={GUILD_TEST_IDS.resistProblem}>
          <SectionError isRetrying={fights.retrying} message={GUILD_RESIST_PHONE_COPY.problem} onRetry={fights.retry} retryLabel={GUILD_NOTICE_COPY.retry} retryingLabel={GUILD_NOTICE_COPY.retrying} />
        </View>
      ) : null}
      {fights.status === "ready" && fightsBySchool ? (
        <>
          <GuildResistFight fight={fightsBySchool[route.school]} forever={fights.data.forever} />
          <GuildResistAbout fights={fights.data} />
        </>
      ) : null}
    </View>
  );
}
