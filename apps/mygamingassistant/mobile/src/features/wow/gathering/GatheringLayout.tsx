import { CLASSIC_ROUTE_TAG } from "@mygamingassistant/api-client/wow/data/provenance/provenanceTags";
import { GATHERING_SKILL_PROMPT } from "@mygamingassistant/api-client/wow/data/professions/gathering/gatheringConfig";
import { rankAdvice } from "@mygamingassistant/api-client/wow/gathering/rankCaps";
import { zoneNameOf } from "@mygamingassistant/api-client/wow/gathering/zoneNameOf";
import type { CharacterDefaultState } from "@mygamingassistant/api-client/wow/types/character/characterDefaultState";
import type { GatheringGuideBase } from "@mygamingassistant/api-client/wow/types/gathering/gatheringGuideBase";
import type { GatheringLoadState } from "@mygamingassistant/api-client/wow/types/gathering/gatheringLoadState";
import type { ZonedData } from "@mygamingassistant/api-client/wow/types/gathering/zonedData";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { SectionError, useTheme } from "@platform/mobile";
import type { ReactNode } from "react";
import { View } from "react-native";
import { GATHERING_MESSAGES } from "../../../constants/wowGathering";
import RouteStepRow from "../shared/RouteStepRow";
import SectionCard from "../shared/SectionCard";
import SkillInputCard from "../shared/SkillInputCard";
import GatheringRankBanner from "./GatheringRankBanner";
import GatheringSkeleton from "./GatheringSkeleton";

interface GatheringLayoutProps<T extends ZonedData> {
  guide: GatheringGuideBase;
  state: GatheringLoadState<T>;
  skill: number | null;
  onSkillChange: (skill: number | null) => void;
  characterDefault: CharacterDefaultState | null;
  faction: PlayerFaction;
  zoneId: number | null;
  /** The kind's "right now": what to gather at your skill, and where. */
  renderNow: (data: T) => ReactNode;
  /** The kind's own route once its data is in; until then, and for a kind without one, the written route. */
  renderRoute?: (data: T) => ReactNode;
  /** The kind's folded reference tables. */
  renderReference: (data: T) => ReactNode;
}

/** Every gathering guide, in this order: what to gather now and where, the route, then the reference tables. */
export default function GatheringLayout<T extends ZonedData>({ guide, state, skill, onSkillChange, characterDefault, faction, zoneId, renderNow, renderRoute, renderReference }: GatheringLayoutProps<T>) {
  const { spacing } = useTheme();
  return (
    <>
      <SectionCard title={GATHERING_MESSAGES.nowTitle(guide.verb)}>
        <SkillInputCard
          characterDefault={characterDefault}
          commitOn="end"
          label={GATHERING_MESSAGES.skillLabel}
          onChange={onSkillChange}
          skill={skill}
          status={rankAdvice(guide.ranks, skill, guide.label) ?? GATHERING_SKILL_PROMPT}
        />
        {state.status === "loading" ? <GatheringSkeleton /> : null}
        {state.status === "error" ? (
          <SectionError
            isRetrying={state.retrying}
            message={GATHERING_MESSAGES.loadFailed(guide.verb)}
            onRetry={() => state.retry()}
            retryingLabel={GATHERING_MESSAGES.retrying}
            retryLabel={GATHERING_MESSAGES.retry}
          />
        ) : null}
        {state.status === "ready" ? (
          <View style={{ gap: spacing.md }}>
            <GatheringRankBanner faction={faction} guide={guide} skill={skill} zoneName={zoneNameOf(state.data.zoneById, zoneId)} />
            {renderNow(state.data)}
          </View>
        ) : null}
      </SectionCard>

      <SectionCard tag={CLASSIC_ROUTE_TAG} title={GATHERING_MESSAGES.routeTitle}>
        {renderRoute && state.status === "ready" ? (
          renderRoute(state.data)
        ) : (
          <View style={{ gap: spacing.sm }}>
            {guide.route.map((step) => (
              <RouteStepRow
                faction={faction}
                key={`${step.skill}-${step.name}`}
                materialsLabel={guide.routeColumns.materials}
                showChip={false}
                sourceLabel={guide.routeColumns.source}
                step={step}
                zoneId={zoneId}
              />
            ))}
          </View>
        )}
      </SectionCard>

      {state.status === "ready" ? (
        <SectionCard title={GATHERING_MESSAGES.referenceTitle}>{renderReference(state.data)}</SectionCard>
      ) : null}
    </>
  );
}
