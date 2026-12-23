import { GUILD_RESIST_TEXT, RESIST_SCHOOL_LABELS } from "@mygamingassistant/api-client/wow/data/guild/guildResistConfig";
import { GUILD_RESIST_PHONE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildResistPhoneCopy";
import type { SimResistanceChange } from "@mygamingassistant/api-client/wow/types/guild/sim/simResistanceChange";
import { useTheme } from "@platform/mobile";
import { Text } from "react-native";
import { GUILD_TEST_IDS } from "../../../../constants/wowGuild";

/** What a resistance option does for its school, "Fire resistance 0 → 10", spoken with "to" in place of the arrow. */
export default function GuildHelpResistance({ resistance }: { resistance: SimResistanceChange }) {
  const { colors, fontSize } = useTheme();
  const school = RESIST_SCHOOL_LABELS[resistance.school];
  return (
    <Text accessibilityLabel={GUILD_RESIST_PHONE_COPY.resistanceSpoken(school, resistance.worn, resistance.after)} style={{ fontSize: fontSize.md, fontWeight: "600", color: colors.foreground }} testID={GUILD_TEST_IDS.resistResistance}>
      {GUILD_RESIST_TEXT.resistance(school, resistance.worn, resistance.after)}
    </Text>
  );
}
