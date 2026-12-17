import type { ReactNode } from "react";
import LoadErrorRetry from "@/components/game/LoadErrorRetry";
import CraftSkillInput from "@/games/wow-forever/components/crafting/CraftSkillInput";
import GatheringNowSkeleton from "@/games/wow-forever/components/gathering/GatheringNowSkeleton";
import GatheringRankBanner from "@/games/wow-forever/components/gathering/GatheringRankBanner";
import GuideSection from "@/games/wow-forever/components/shared/GuideSection";
import { GATHERING_SKILL_PROMPT } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { rankAdvice } from "@mygamingassistant/api-client/wow/gathering/rankCaps";
import { zoneNameOf } from "@mygamingassistant/api-client/wow/gathering/zoneNameOf";
import type { GatheringGuideBase } from "@mygamingassistant/api-client/wow/types/gathering/gatheringGuideBase";
import type { GatheringLoadState } from "@mygamingassistant/api-client/wow/types/gathering/gatheringLoadState";
import type { ZonedData } from "@mygamingassistant/api-client/wow/types/gathering/zonedData";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";

interface GatheringNowSectionProps<T extends ZonedData> {
  guide: GatheringGuideBase;
  state: GatheringLoadState<T>;
  skill: number | null;
  onSkillChange: (skill: number | null) => void;
  characterDefault: CharacterDefaultState | null;
  faction: PlayerFaction;
  zoneId: number | null;
  /** What to gather and where, once the data is in — the guide kind's own "right now". */
  renderResults: (data: T) => ReactNode;
}

/** The top of a gathering guide: your skill, the capped banner, then what to gather and where. */
export default function GatheringNowSection<T extends ZonedData>({
  guide,
  state,
  skill,
  onSkillChange,
  characterDefault,
  faction,
  zoneId,
  renderResults,
}: GatheringNowSectionProps<T>) {
  return (
    <GuideSection id="now" title={`What can I ${guide.verb} right now?`}>
      <CraftSkillInput
        skill={skill}
        onChange={onSkillChange}
        currentRowId={null}
        characterDefault={characterDefault}
        status={rankAdvice(guide.ranks, skill, guide.label) ?? GATHERING_SKILL_PROMPT}
      />
      {state.status === "loading" && <GatheringNowSkeleton />}
      {state.status === "error" && (
        <LoadErrorRetry message={`Couldn't load where to ${guide.verb}.`} onRetry={state.retry} retrying={state.retrying} />
      )}
      {state.status === "ready" && (
        <div className="space-y-3">
          <GatheringRankBanner
            guide={guide}
            skill={skill}
            faction={faction}
            zoneName={zoneNameOf(state.data.zoneById, zoneId)}
          />
          {renderResults(state.data)}
        </div>
      )}
    </GuideSection>
  );
}
