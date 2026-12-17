import { useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import CraftSkillInput from "@/games/wow-forever/components/crafting/CraftSkillInput";
import GoldHerbRow from "@/games/wow-forever/components/gold/GoldHerbRow";
import GoldHerbVerdictSummary from "@/games/wow-forever/components/gold/GoldHerbVerdictSummary";
import GoldHerbsSkeleton from "@/games/wow-forever/components/gold/GoldHerbsSkeleton";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { useScrollToHashOnLoad } from "@/games/wow-forever/hooks/useScrollToHashOnLoad";
import { BLACK_LOTUS_NOTE_MIN_SKILL, herbGoldEmptyText, herbGoldIntro } from "@mygamingassistant/api-client/wow/data/gold/herbGoldCopy";
import { GOLD_HERBS_SECTION_ID } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { HERBALISM_GUIDE } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { herbGoldEmptyReason, herbGoldRows } from "@mygamingassistant/api-client/wow/gold/herbGold";
import { LOAD_STATUS } from "@mygamingassistant/api-client/wow/data/loadStatus";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useCraftingSkill } from "@mygamingassistant/api-client/wow/hooks/useCraftingSkill";
import { useGatheringLoad } from "@mygamingassistant/api-client/wow/hooks/useGatheringLoad";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface GoldHerbsSectionProps {
  faction: PlayerFaction;
  level: number | null;
}

/** The herbs that sell best at the auction house that you can pick at your skill, and the subzone to pick them in. */
export default function GoldHerbsSection({ faction, level }: GoldHerbsSectionProps) {
  const state = useGatheringLoad(HERBALISM_GUIDE, loadGatheringData);
  const [skill, setSkill, characterDefault] = useCraftingSkill("herbalism");
  const { status: priceStatus, prices } = useAuctionPrices();
  const pricesPending = priceStatus === LOAD_STATUS.loading;
  useScrollToHashOnLoad(GOLD_HERBS_SECTION_ID);
  const { rows, emptyText } = useMemo(() => {
    if (state.status !== "ready" || pricesPending) return { rows: [], emptyText: "" };
    const input = { nodes: state.data.nodes, skill, faction, level, zoneById: state.data.zoneById, prices };
    const found = herbGoldRows(input);
    return { rows: found, emptyText: found.length === 0 ? herbGoldEmptyText(herbGoldEmptyReason(input), level) : "" };
  }, [state, pricesPending, skill, faction, level, prices]);
  const loading = state.status === "loading" || pricesPending;
  return (
    <GuideSection
      id={GOLD_HERBS_SECTION_ID}
      title="Gold from herbs"
      intro={herbGoldIntro(prices !== null)}
    >
      <CraftSkillInput
        skill={skill}
        onChange={setSkill}
        currentRowId={null}
        characterDefault={characterDefault}
        status={skill === null ? "Type your Herbalism skill to see which herbs you can pick." : `Herbs that open at Herbalism ${skill} or less.`}
      />
      <PriceStatus withoutPrices="showing the herbs without prices" />
      {loading && skill !== null && <GoldHerbsSkeleton />}
      {state.status === "error" && <LoadErrorRetry message="Couldn't load where herbs grow." onRetry={state.retry} retrying={state.retrying} />}
      {state.status === "ready" && !pricesPending && skill !== null && (
        <>
          <GoldHerbVerdictSummary rows={rows} />
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
              {emptyText}
            </p>
          ) : (
            <ol className="space-y-3 list-none" role="list" aria-label="Best herbs for gold">
              {rows.map((row, i) => (
                <GoldHerbRow key={row.itemId} row={row} rank={i + 1} showPrice={prices !== null} />
              ))}
            </ol>
          )}
          <p className="text-xs text-muted-foreground">
            Spawn points and zones: <ProvenanceBadge {...CLASSIC_ROUTE_TAG} /> Forever's new herbs and zones aren't known yet, so they
            aren't listed. {skill >= BLACK_LOTUS_NOTE_MIN_SKILL ? "Black Lotus is a rare spawn, not a farm. " : ""}The other faction's ground
            {level === null ? "" : " and zones above your level"} is left out.
          </p>
        </>
      )}
    </GuideSection>
  );
}
