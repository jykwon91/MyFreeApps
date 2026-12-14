import FoodDirectionsLink from "@/games/wow-forever/components/food/detail/FoodDirectionsLink";
import { DETAIL_LINK, DETAIL_SECTION } from "@/games/wow-forever/components/food/detail/detailStyles";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PVP_RANK_REWARDS, PVP_REWARDS_SOURCE, PVP_REWARDS_TEXT } from "@mygamingassistant/api-client/wow/data/vendors/pvpRankRewards";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";
import type { PvpHall } from "@mygamingassistant/api-client/wow/types/vendors/pvpHall";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

/** What each PvP rank lets you buy (Blizzard), and where Classic's quartermasters stood. */
export default function PvpRankPanel({ halls, faction }: { halls: readonly PvpHall[]; faction: PlayerFaction }) {
  return (
    <section className={DETAIL_SECTION} aria-labelledby="vendor-pvp-heading" data-testid="vendor-pvp">
      <h2 id="vendor-pvp-heading" className="flex flex-wrap items-center gap-2 text-lg font-semibold">
        {PVP_REWARDS_TEXT.title} <ProvenanceBadge provenance={PROVENANCE.published} />
      </h2>
      <p className="text-sm text-muted-foreground">{PVP_REWARDS_TEXT.intro}</p>
      <ul className="space-y-1 text-sm">
        {PVP_RANK_REWARDS.map(({ rank, reward }) => (
          <li key={rank} className="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2">
            <span className="text-muted-foreground tabular-nums">{PVP_REWARDS_TEXT.rankLabel(rank)}</span>
            <span>{reward}</span>
          </li>
        ))}
      </ul>
      <p className="text-sm text-muted-foreground">{PVP_REWARDS_TEXT.unknown}</p>
      <a href={PVP_REWARDS_SOURCE.url} target="_blank" rel="noreferrer" className={DETAIL_LINK}>
        {PVP_REWARDS_SOURCE.label}
      </a>
      {halls
        .filter((hall) => hall.faction === faction)
        .map((hall) => (
          <div key={hall.name} className="flex flex-wrap items-center justify-between gap-x-3" data-testid="vendor-pvp-hall">
            <p className="flex flex-wrap items-center gap-2 text-sm">
              {PVP_REWARDS_TEXT.halls} <span className="font-semibold">{hall.name}</span>
              <span className="text-muted-foreground">
                {hall.zoneName} · {hall.x.toFixed(1)}, {hall.y.toFixed(1)}
              </span>
              <ProvenanceBadge provenance={PROVENANCE.noSource} />
            </p>
            <FoodDirectionsLink spot={hall} name={hall.name} />
          </div>
        ))}
    </section>
  );
}
