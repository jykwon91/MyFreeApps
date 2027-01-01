import { GUILD_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRefreshConfig";
import { refreshCooldownCopy } from "@mygamingassistant/api-client/wow/data/refreshCooldownCopy";
import { cooldownMinutes } from "@mygamingassistant/api-client/wow/lib/refreshCooldown";
import type { GuildRefresh } from "@mygamingassistant/api-client/wow/types/guild/guildRefresh";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";
import { useCooldownAnnouncement } from "./useCooldownAnnouncement";

interface GuildRefreshButtonProps {
  /** The refresh and its state, kept above the tabs. */
  guildRefresh: GuildRefresh;
}

/** "Refresh now": re-pulls the roster and members from Blizzard, as the website does; waits out the server's cooldown and says how long. */
export default function GuildRefreshButton({ guildRefresh }: GuildRefreshButtonProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { isRefreshing, cooldownLeft, refresh } = guildRefresh;
  const coolingDown = cooldownLeft > 0 && !isRefreshing;
  const cooldownNote = coolingDown ? refreshCooldownCopy(cooldownMinutes(cooldownLeft)) : undefined;
  // A live region is read on Android only; this reads on both, once, after a press.
  const announceOnPress = useCooldownAnnouncement(cooldownNote);
  return (
    <View style={{ alignItems: "flex-start", gap: spacing.xs }} testID={GUILD_TEST_IDS.refresh}>
      <LoadingButton disabled={coolingDown} isLoading={isRefreshing} loadingText={GUILD_REFRESH_COPY.loading} onPress={() => {
          announceOnPress();
          void refresh();
        }} variant="secondary">
        {GUILD_REFRESH_COPY.button}
      </LoadingButton>
      {cooldownNote ? (
        <Text style={{ fontSize: fontSize.xs, color: colors.mutedForeground }} testID={GUILD_TEST_IDS.refreshNote}>
          {cooldownNote}
        </Text>
      ) : null}
    </View>
  );
}
