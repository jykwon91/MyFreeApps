import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WALK_STATUS, type WalkStatus } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import { STEP_KIND, type Directions } from "@mygamingassistant/api-client/wow/worldMap/directions";
import type { ResolvedEnd } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { Banner, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import DirectionStepRow from "./DirectionStepRow";
import DirectionsStepsSkeleton from "./DirectionsStepsSkeleton";

interface DirectionsStepsProps {
  faction: PlayerFaction;
  from: ResolvedEnd | null;
  to: ResolvedEnd;
  /** undefined until there's a start; null when no route connects the ends. */
  directions: Directions | null | undefined;
  walkStatus: WalkStatus;
  /** The route is still being worked out, so what is below is not it yet. */
  isPlanning: boolean;
  onRetryWalk: () => void;
  /** Shows a step's leg on the map. */
  onShowStepOnMap: (step: number) => void;
}

/** What's under the fields: why there are no steps yet, the walking routes loading, or the numbered steps with what to know on the way. */
export default function DirectionsSteps({ faction, from, to, directions, walkStatus, isPlanning, onRetryWalk, onShowStepOnMap }: DirectionsStepsProps) {
  const { colors, spacing, fontSize } = useTheme();
  const muted = { fontSize: fontSize.sm, color: colors.mutedForeground } as const;
  if (!from) return <Text style={muted}>{DIRECTIONS_COPY.needStart}</Text>;
  if (isPlanning || walkStatus === WALK_STATUS.loading) return <DirectionsStepsSkeleton />;
  if (!directions) return <Text style={{ fontSize: fontSize.md, color: colors.foreground }}>{DIRECTIONS_COPY.noRoute(from.title, to.title, FACTION_NAME[faction])}</Text>;
  const usesTransport = directions.steps.some((step) => step.kind === STEP_KIND.boat || step.kind === STEP_KIND.zeppelin || step.kind === STEP_KIND.tram);
  return (
    <View style={{ gap: spacing.md }}>
      {walkStatus === WALK_STATUS.outdated ? <Banner message={DIRECTIONS_COPY.walkAppOutdated} tone="warning" /> : null}
      {walkStatus === WALK_STATUS.error ? <Banner actions={[{ label: DIRECTIONS_COPY.retry, onPress: onRetryWalk }]} message={DIRECTIONS_COPY.walkLoadFailed} tone="warning" /> : null}
      <View style={{ gap: spacing.md }} testID={DIRECTIONS_TEST_IDS.steps}>
        {directions.steps.map((step, i) => (
          <DirectionStepRow key={`${i}-${step.text}`} number={i + 1} onShowOnMap={() => onShowStepOnMap(i + 1)} step={step} total={directions.steps.length} />
        ))}
      </View>
      <View style={{ gap: spacing.xs }}>
        <Text style={muted}>{directions.straightWalks ? DIRECTIONS_COPY.straightWalks : DIRECTIONS_COPY.groundWalks}</Text>
        {directions.usesFlight ? <Text style={muted}>{DIRECTIONS_COPY.flightsDiscover}</Text> : null}
        {usesTransport ? <Text style={muted}>{DIRECTIONS_COPY.transportLoop}</Text> : null}
      </View>
    </View>
  );
}
