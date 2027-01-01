import { useGuildResistRoute } from "@mygamingassistant/api-client/wow/hooks/useGuildResistRoute";
import type { GuildTab } from "@mygamingassistant/api-client/wow/types/guild/guildTab";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { GUILD_MESSAGES, GUILD_TEST_IDS } from "../../../constants/wowGuild";
import GuildBannerSkeleton from "./GuildBannerSkeleton";
import GuildFirstsSkeleton from "./GuildFirstsSkeleton";
import GuildCraftingSkeleton from "./crafting/GuildCraftingSkeleton";
import GuildRosterSkeleton from "./GuildRosterSkeleton";
import GuildHelpSkeletonShape from "./help/GuildHelpSkeletonShape";
import GuildHomeSkeleton from "./home/GuildHomeSkeleton";
import GuildTitlesSkeleton from "./GuildTitlesSkeleton";

interface GuildSkeletonProps {
  /** The tab the link opens on: only its body is sketched, as only it will load. */
  tab: GuildTab;
}

/** The guild screen while it loads: the banner, the tab row and the open tab's body. */
export default function GuildSkeleton({ tab }: GuildSkeletonProps) {
  const { spacing } = useTheme();
  const [resistRoute] = useGuildResistRoute();
  return (
    <LoadingRegion label={GUILD_MESSAGES.loading} style={{ gap: spacing.lg }}>
      <GuildBannerSkeleton />
      <Skeleton height={MIN_TOUCH_TARGET + spacing.sm} testID={GUILD_TEST_IDS.tabsSkeleton} />
      {tab === "home" ? <GuildHomeSkeleton /> : null}
      {tab === "firsts" ? <GuildFirstsSkeleton /> : null}
      {tab === "titles" ? <GuildTitlesSkeleton /> : null}
      {tab === "roster" ? <GuildRosterSkeleton /> : null}
      {tab === "crafting" ? <GuildCraftingSkeleton /> : null}
      {tab === "help" ? <GuildHelpSkeletonShape isResist={resistRoute.isResist} /> : null}
    </LoadingRegion>
  );
}
