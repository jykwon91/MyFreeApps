import { LoadingButton } from "@platform/ui";
import { GUILD_REFRESH_COPY } from "@mygamingassistant/api-client/wow/data/guild/guildRefreshConfig";
import { refreshCooldownCopy } from "@mygamingassistant/api-client/wow/data/refreshCooldownCopy";
import { useGuildRefresh } from "@mygamingassistant/api-client/wow/hooks/useGuildRefresh";
import { cooldownMinutes } from "@mygamingassistant/api-client/wow/lib/refreshCooldown";
import type { GuildResponse } from "@mygamingassistant/api-client/wow/types/guild/guildResponse";

interface GuildRefreshButtonProps {
  guild: GuildResponse;
  refetch: () => unknown;
}

/** "Refresh now": re-pulls the roster and members from Blizzard; waits out the server's cooldown. */
export default function GuildRefreshButton({ guild, refetch }: GuildRefreshButtonProps) {
  const { isRefreshing, cooldownLeft, refresh } = useGuildRefresh(guild, refetch);
  const coolingDown = cooldownLeft > 0 && !isRefreshing;
  return (
    <div className="flex flex-wrap items-center gap-2">
      <LoadingButton
        variant="secondary"
        size="sm"
        isLoading={isRefreshing}
        loadingText={GUILD_REFRESH_COPY.loading}
        disabled={coolingDown}
        onClick={() => void refresh()}
        className="min-h-[44px]"
      >
        {GUILD_REFRESH_COPY.button}
      </LoadingButton>
      {coolingDown ? (
        <span role="status" className="text-xs text-muted-foreground">
          {refreshCooldownCopy(cooldownMinutes(cooldownLeft))}
        </span>
      ) : null}
    </div>
  );
}
