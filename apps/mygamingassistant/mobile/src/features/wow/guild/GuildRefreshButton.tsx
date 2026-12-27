import { GUILD_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRefreshConfig";
import { refreshCooldownCopy } from "@mygamingassistant/api-client/wow/data/refreshCooldownCopy";
import { useGuildRefresh } from "@mygamingassistant/api-client/wow/hooks/useGuildRefresh";
import { cooldownMinutes } from "@mygamingassistant/api-client/wow/lib/refreshCooldown";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { GUILD_TEST_IDS } from "../../../constants/wowGuild";

interface GuildRefreshButtonProps {
  guild: GuildResponse;
  refetch: () => unknown;
}

/** "Refresh now": re-pulls the roster and members from Blizzard, as the website does; waits out the server's cooldown and says how long. */
export default function GuildRefreshButton({ guild, refetch }: GuildRefreshButtonProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { isRefreshing, cooldownLeft, refresh } = useGuildRefresh(guild, refetch);
  const coolingDown = cooldownLeft > 0 && !isRefreshing;
  return (
    <View style={{ alignItems: "flex-start", gap: spacing.xs }} testID={GUILD_TEST_IDS.refresh}>
      <LoadingButton disabled={coolingDown} isLoading={isRefreshing} loadingText={GUILD_REFRESH_COPY.loading} onPress={() => void refresh()} variant="secondary">
        {GUILD_REFRESH_COPY.button}
      </LoadingButton>
      {coolingDown ? (
        <Text accessibilityLiveRegion="polite" style={{ fontSize: fontSize.xs, color: colors.mutedForeground }} testID={GUILD_TEST_IDS.refreshNote}>
          {refreshCooldownCopy(cooldownMinutes(cooldownLeft))}
        </Text>
      ) : null}
    </View>
  );
}
