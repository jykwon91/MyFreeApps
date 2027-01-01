import { CHARACTER_PAGE_PATH } from "@mygamingassistant/api-client/wow/data/character/characterConfig";
import { GUILD_PAGE_STATES, GUILD_STATE_MESSAGES, type GuildPageState } from "@mygamingassistant/api-client/wow/data/guild/guildConfig";
import { GUILD_NOTICE_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRosterCopy";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";
import TextLink from "../shared/TextLink";
import WowLink from "../shared/WowLink";

interface GuildStateNoticeProps {
  state: GuildPageState;
  /** Checks again, while the roster is being collected. */
  onCheck: () => void;
  isChecking: boolean;
}

/** What stands in for the members: guild not stored, roster not collected yet, or guild gone. */
export default function GuildStateNotice({ state, onCheck, isChecking }: GuildStateNoticeProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm, padding: spacing.lg, borderWidth: 1, borderStyle: "dashed", borderRadius: radius.md, borderColor: colors.inputBorder, backgroundColor: colors.card }} testID={GUILD_TEST_IDS.state}>
      <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{GUILD_STATE_MESSAGES[state]}</Text>
      {state === GUILD_PAGE_STATES.collecting ? (
        <LoadingButton isLoading={isChecking} loadingText={GUILD_NOTICE_COPY.checking} onPress={onCheck} variant="secondary">
          {GUILD_NOTICE_COPY.check}
        </LoadingButton>
      ) : null}
      <WowLink fallback={null} href={CHARACTER_PAGE_PATH}>
        {(open) => <TextLink label={GUILD_NOTICE_COPY.lookUp} onPress={open} />}
      </WowLink>
    </View>
  );
}
