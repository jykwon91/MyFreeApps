import { useMemo, useState } from "react";
import GoldFarmCard from "@/games/wow-forever/components/gold/GoldFarmCard";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import SegmentedToggle from "@/games/wow-forever/components/shared/SegmentedToggle";
import { FARM_SORT, farmsFor, GOLD_FARM_SECTION_ID, type FarmSort } from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { GOLD_SORT_OPTIONS } from "@mygamingassistant/api-client/wow/data/gold/goldConfig";
import { goldFarms } from "@mygamingassistant/api-client/wow/gold/goldFarmsData";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { PROVENANCE } from "@mygamingassistant/api-client/wow/types/provenance/provenance";

interface GoldFarmSectionProps {
  level: number | null;
}

/** The best mobs to farm at your level, worked out from Classic's loot tables. */
export default function GoldFarmSection({ level }: GoldFarmSectionProps) {
  const [skinning, setSkinning] = useState(false);
  const [sort, setSort] = useState<FarmSort>(FARM_SORT.gold);
  const { prices } = useAuctionPrices();
  const farms = useMemo(
    () => (level === null ? [] : farmsFor(goldFarms(), level, { skinning, sort, prices })),
    [level, skinning, sort, prices],
  );
  return (
    <GuideSection
      id={GOLD_FARM_SECTION_ID}
      title={GOLD_COPY.farm.title}
      intro={GOLD_COPY.farm.intro}
    >
      <div className="flex flex-wrap items-center gap-3">
        <SegmentedToggle label={GOLD_COPY.farm.sortLabel} options={GOLD_SORT_OPTIONS} value={sort} onChange={setSort} />
        <label className="inline-flex min-h-[44px] items-center gap-2 text-sm">
          <input type="checkbox" checked={skinning} onChange={(e) => setSkinning(e.target.checked)} className="h-4 w-4" />
          {GOLD_COPY.farm.skinning}
        </label>
      </div>
      {level === null ? (
        <p className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
          {GOLD_COPY.farm.needLevel}
        </p>
      ) : (
        <>
          <p className="text-xs text-muted-foreground">
            {GOLD_COPY.farm.range(level)} {GOLD_COPY.farm.method} <ProvenanceBadge provenance={PROVENANCE.classic} />
          </p>
          <PriceStatus withoutPrices={GOLD_COPY.farm.withoutPrices} />
          <ol className="space-y-3 list-none">
            {farms.map((farm, i) => (
              <GoldFarmCard key={farm.npcId} farm={farm} rank={i + 1} skinning={skinning} prices={prices} />
            ))}
          </ol>
        </>
      )}
    </GuideSection>
  );
}
