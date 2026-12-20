import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { GOLD_SORT_OPTIONS } from "@mygamingassistant/api-client/wow/data/gold/goldConfig";
import { FARM_SORT, farmsFor, type FarmSort } from "@mygamingassistant/api-client/wow/gold/goldFarms";
import { loadGoldFarms } from "@mygamingassistant/api-client/wow/gold/loadGoldFarms";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useRetryableLoad } from "@mygamingassistant/api-client/wow/hooks/useRetryableLoad";
import { SEGMENT_ROLE, SectionError, SegmentedControl, SwitchRow, useTheme } from "@platform/mobile";
import { useMemo, useState } from "react";
import { Text, View } from "react-native";
import { GOLD_MESSAGES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import PriceStatusLine from "../prices/PriceStatusLine";
import SectionCard from "../shared/SectionCard";
import GoldFarmCard from "./GoldFarmCard";
import GoldFarmsSkeleton from "./GoldFarmsSkeleton";

/** The best mobs to farm at your level, from Classic's loot tables, priced at the auction house when its prices are in. */
export default function GoldFarmSection({ level }: { level: number | null }) {
  const { colors, spacing, fontSize } = useTheme();
  const [skinning, setSkinning] = useState(false);
  const [sort, setSort] = useState<FarmSort>(FARM_SORT.gold);
  const load = useRetryableLoad(loadGoldFarms);
  const { prices } = useAuctionPrices();
  const loaded = load.status === "ready" ? load.data : null;
  const farms = useMemo(() => (loaded && level !== null ? farmsFor(loaded, level, { skinning, sort, prices }) : []), [loaded, level, skinning, sort, prices]);
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  return (
    <SectionCard title={GOLD_COPY.farm.title}>
      <View style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.farm}>
        <Text style={note}>{GOLD_COPY.farm.intro}</Text>
        <SegmentedControl
          accessibilityLabel={GOLD_COPY.farm.sortLabel}
          onChange={setSort}
          role={SEGMENT_ROLE.radio}
          segments={GOLD_SORT_OPTIONS.map(({ id, label }) => ({ value: id, label }))}
          value={sort}
        />
        <SwitchRow label={GOLD_COPY.farm.skinning} onValueChange={setSkinning} value={skinning} />
        {level === null ? (
          <Text style={note} testID={GOLD_TEST_IDS.farmNeedLevel}>
            {GOLD_COPY.farm.needLevel}
          </Text>
        ) : (
          <>
            <Text style={note}>{GOLD_COPY.farm.range(level)}</Text>
            <PriceStatusLine withoutPrices={GOLD_COPY.farm.withoutPrices} />
            {load.status === "loading" ? <GoldFarmsSkeleton /> : null}
            {load.status === "error" ? (
              <SectionError
                isRetrying={load.retrying}
                message={GOLD_MESSAGES.farmsLoadError}
                onRetry={load.retry}
                retryLabel={GOLD_MESSAGES.retry}
                retryingLabel={GOLD_MESSAGES.retrying}
              />
            ) : null}
            {load.status === "ready" && farms.length === 0 ? (
              <Text style={note} testID={GOLD_TEST_IDS.farmEmpty}>
                {GOLD_MESSAGES.noFarms}
              </Text>
            ) : null}
            {farms.map((farm, index) => (
              <GoldFarmCard farm={farm} key={farm.npcId} prices={prices} rank={index + 1} skinning={skinning} />
            ))}
          </>
        )}
      </View>
    </SectionCard>
  );
}
