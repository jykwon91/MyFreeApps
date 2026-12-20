import { GOLD_COPY } from "@mygamingassistant/api-client/wow/data/gold/goldPageCopy";
import { herbGoldEmptyText, herbGoldIntro } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { HERBALISM_GUIDE } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { herbGoldEmptyReason, herbGoldRows } from "@mygamingassistant/api-client/wow/gold/herbGold";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";
import { herbFootnote, herbSkillStatus } from "@mygamingassistant/api-client/wow/lib/gold/herbRowText";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError, useTheme } from "@platform/mobile";
import { useMemo } from "react";
import { Text, View } from "react-native";
import { GATHERING_MESSAGES } from "../../../constants/wowGathering";
import { GOLD_MESSAGES, GOLD_TEST_IDS } from "../../../constants/wowGold";
import PriceStatusLine from "../prices/PriceStatusLine";
import ProvenanceBadge from "../shared/ProvenanceBadge";
import SectionCard from "../shared/SectionCard";
import SkillInputCard from "../shared/SkillInputCard";
import GoldHerbRow from "./GoldHerbRow";
import GoldHerbsSkeleton from "./GoldHerbsSkeleton";
import GoldHerbVerdictSummary from "./GoldHerbVerdictSummary";

interface GoldHerbsSectionProps {
  faction: PlayerFaction;
  level: number | null;
}

/** The herbs that sell best at the auction house that you can pick at your skill, and the subzone to pick them in. */
export default function GoldHerbsSection({ faction, level }: GoldHerbsSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const state = useGatheringLoad(HERBALISM_GUIDE, loadGatheringData);
  const [skill, setSkill, characterDefault] = useCraftingSkill("herbalism");
  const { status: priceStatus, prices } = useAuctionPrices();
  const pricesPending = priceStatus === LOAD_STATUS.loading;
  const data = state.status === "ready" ? state.data : null;
  const { rows, emptyText } = useMemo(() => {
    if (!data || pricesPending) return { rows: [], emptyText: "" };
    const input = { nodes: data.nodes, skill, faction, level, zoneById: data.zoneById, prices };
    const found = herbGoldRows(input);
    return { rows: found, emptyText: found.length === 0 ? herbGoldEmptyText(herbGoldEmptyReason(input), level) : "" };
  }, [data, pricesPending, skill, faction, level, prices]);
  const note = { fontSize: fontSize.sm, color: colors.mutedForeground };
  const isLoading = state.status === "loading" || pricesPending;
  return (
    <SectionCard title={GOLD_COPY.herbs.title}>
      <View style={{ gap: spacing.md }} testID={GOLD_TEST_IDS.herbs}>
        <Text style={note}>{herbGoldIntro(prices !== null)}</Text>
        <SkillInputCard
          characterDefault={characterDefault}
          commitOn="end"
          label={GATHERING_MESSAGES.skillLabel}
          onChange={setSkill}
          skill={skill}
          status={herbSkillStatus(skill)}
        />
        <PriceStatusLine withoutPrices={GOLD_COPY.herbs.withoutPrices} />
        {isLoading && skill !== null ? <GoldHerbsSkeleton /> : null}
        {state.status === "error" ? (
          <SectionError
            isRetrying={state.retrying}
            message={GOLD_COPY.herbs.loadError}
            onRetry={() => state.retry()}
            retryLabel={GOLD_MESSAGES.retry}
            retryingLabel={GOLD_MESSAGES.retrying}
          />
        ) : null}
        {data && !pricesPending && skill !== null ? (
          <>
            <GoldHerbVerdictSummary rows={rows} />
            {rows.length === 0 ? (
              <Text style={note} testID={GOLD_TEST_IDS.herbEmpty}>
                {emptyText}
              </Text>
            ) : (
              rows.map((row, index) => <GoldHerbRow key={row.itemId} rank={index + 1} row={row} showPrice={prices !== null} />)
            )}
            <View style={{ gap: spacing.xs }}>
              <Text style={note}>{GOLD_COPY.herbs.spotsLabel}</Text>
              <ProvenanceBadge {...CLASSIC_ROUTE_TAG} />
              <Text style={note}>{herbFootnote(skill, level)}</Text>
            </View>
          </>
        ) : null}
      </View>
    </SectionCard>
  );
}
