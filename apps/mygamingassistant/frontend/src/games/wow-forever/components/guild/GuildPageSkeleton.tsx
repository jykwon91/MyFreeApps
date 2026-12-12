import GuildArenaSkeleton from "@/games/wow-forever/components/guild/GuildArenaSkeleton";
import GuildCraftingSkeleton from "@/games/wow-forever/components/guild/GuildCraftingSkeleton";
import GuildFirstsSkeleton from "@/games/wow-forever/components/guild/GuildFirstsSkeleton";
import GuildRosterSkeleton from "@/games/wow-forever/components/guild/GuildRosterSkeleton";
import GuildShoutoutSkeleton from "@/games/wow-forever/components/guild/GuildShoutoutSkeleton";
import GuildTitlesSkeleton from "@/games/wow-forever/components/guild/GuildTitlesSkeleton";
import GuildWeekSkeleton from "@/games/wow-forever/components/guild/GuildWeekSkeleton";
import { GUILD_TAB_LABELS, GUILD_TABS } from "@mygamingassistant/api-client/wow/data/guild/guildTabs";
import { TAB_LIST_LAYOUTS } from "@mygamingassistant/api-client/wow/data/shared/tabListLayouts";
import type { GuildTab } from "@mygamingassistant/api-client/wow/types/guild/guildTab";

interface GuildPageSkeletonProps {
  /** The tab the link opens on: only its body is sketched, as only it will load. */
  tab: GuildTab;
}

/** The guild page while it loads: banner, the tab row, and the open tab's body. */
export default function GuildPageSkeleton({ tab }: GuildPageSkeletonProps) {
  return (
    <div className="space-y-4" aria-hidden data-testid="guild-page-skeleton">
      <div className="h-[196px] rounded-2xl bg-muted animate-pulse sm:h-[220px]" data-testid="guild-banner-skeleton" />
      <div className={TAB_LIST_LAYOUTS.scroll.list} data-testid="guild-tabs-skeleton">
        {GUILD_TABS.map((t) => (
          // The real labels, invisible, so each pill is its tab's width.
          <div key={t} className={`${TAB_LIST_LAYOUTS.scroll.tab} flex items-center bg-muted text-sm font-medium text-transparent animate-pulse`}>
            {GUILD_TAB_LABELS[t]}
          </div>
        ))}
      </div>
      {tab === "home" && (
        <>
          <GuildShoutoutSkeleton />
          <GuildArenaSkeleton />
          <GuildWeekSkeleton />
        </>
      )}
      {tab === "firsts" && <GuildFirstsSkeleton />}
      {tab === "titles" && <GuildTitlesSkeleton />}
      {tab === "crafting" && <GuildCraftingSkeleton />}
      {tab === "roster" && <GuildRosterSkeleton />}
    </div>
  );
}
