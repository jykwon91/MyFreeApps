import { useMemo } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import CraftSkillInput from "@/games/wow-forever/components/crafting/CraftSkillInput";
import GoldHerbRow from "@/games/wow-forever/components/gold/GoldHerbRow";
import GoldHerbsSkeleton from "@/games/wow-forever/components/gold/GoldHerbsSkeleton";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import ProvenanceBadge from "@/games/wow-forever/components/shared/ProvenanceBadge";
import { useScrollToHashOnLoad } from "@/games/wow-forever/hooks/useScrollToHashOnLoad";
import { GOLD_HERBS_SECTION_ID } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { HERBALISM_GUIDE } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringGuides";
import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { loadGatheringData } from "@mygamingassistant/api-client/wow/gathering/loadGatheringData";
import { herbGoldRows } from "@mygamingassistant/api-client/wow/gold/herbGold";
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
  const rows = useMemo(
    () =>
      state.status === "ready" && !pricesPending
        ? herbGoldRows({ nodes: state.data.nodes, skill, faction, level, zoneById: state.data.zoneById, prices })
        : [],
    [state, pricesPending, skill, faction, level, prices],
  );
  return (
    <GuideSection
      id={GOLD_HERBS_SECTION_ID}
      title="Gold from herbs"
      intro="Herbs you can pick at your skill, best-selling first, with the subzone that has the most of each. Ranked by what one herb sells for at the auction house; we don't show gold an hour because Classic's data has no herb respawn times."
    >
      <CraftSkillInput
        skill={skill}
        onChange={setSkill}
        currentRowId={null}
        characterDefault={characterDefault}
        status={skill === null ? "Type your Herbalism skill to see which herbs you can pick." : `Herbs that open at Herbalism ${skill} or less.`}
      />
      <PriceStatus withoutPrices="showing the herbs without prices" />
      {(state.status === "loading" || pricesPending) && <GoldHerbsSkeleton />}
      {state.status === "error" && <LoadErrorRetry message="Couldn't load where herbs grow." onRetry={state.retry} retrying={false} />}
      {state.status === "ready" && !pricesPending && skill !== null && (
        <>
          {rows.length === 0 ? (
            <p className="rounded-xl border border-dashed bg-card p-6 text-sm text-muted-foreground">
              No herb you can pick has enough spawns on your side to be worth the trip.
            </p>
          ) : (
            <ol className="space-y-3 list-none" aria-label="Best herbs for gold">
              {rows.map((row, i) => (
                <GoldHerbRow key={row.itemId} row={row} rank={i + 1} />
              ))}
            </ol>
          )}
          <p className="text-xs text-muted-foreground">
            Spawn points and zones: <ProvenanceBadge {...CLASSIC_ROUTE_TAG} /> Forever's new herbs and zones aren't known yet, so they
            aren't listed. Black Lotus is a rare spawn, not a farm. The other faction's ground{level === null ? "" : " and zones above your level"} is left out. A herb nobody is selling shows "no auction price" and goes last.
          </p>
        </>
      )}
    </GuideSection>
  );
}
