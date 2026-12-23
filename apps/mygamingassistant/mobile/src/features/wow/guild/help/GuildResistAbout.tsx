import { GUILD_RESIST_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import type { ResistFights } from "@mygamingassistant/api-client/wow/types/guild/sim/resistFights";
import { useTheme } from "@platform/mobile";
import { View } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";
import BulletLine from "../../shared/BulletLine";
import GuildHelpFold from "./GuildHelpFold";

/** What every resistance number assumes, and the schools with no fight: two folds, kept up in the header so they are not behind the whole list of cards. */
export default function GuildResistAbout({ fights }: { fights: ResistFights }) {
  const { spacing } = useTheme();
  return (
    <View testID={GUILD_TEST_IDS.resistAbout}>
      <GuildHelpFold foldKey="resist:assumptions" label={GUILD_RESIST_TEXT.assumptionsSummary}>
        <View style={{ gap: spacing.xs }}>
          {fights.assumptions.map((assumption) => (
            <BulletLine isMuted key={assumption} size="sm" text={assumption} />
          ))}
        </View>
      </GuildHelpFold>
      <GuildHelpFold foldKey="resist:leftOut" label={GUILD_RESIST_TEXT.leftOutSummary}>
        <View style={{ gap: spacing.xs }}>
          {fights.leftOut.map(({ school, reason }) => (
            <BulletLine isMuted key={school} size="sm" text={reason} />
          ))}
        </View>
      </GuildHelpFold>
    </View>
  );
}
