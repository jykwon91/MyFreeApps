import { FACTION_NAME } from "@mygamingassistant/api-client/wow/data/factionNames";
import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { WALK_STATUS, type WalkStatus } from "@mygamingassistant/api-client/wow/hooks/useWalkGraphs";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";
import type { Directions } from "@mygamingassistant/api-client/wow/worldMap/directions";
import type { ResolvedEnd } from "@mygamingassistant/api-client/wow/worldMap/trip";
import { Banner, LoadingButton, LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useLargeText, useTheme } from "@platform/mobile";
import type { ComponentRef, Ref } from "react";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ScrollView, Text, useWindowDimensions, View } from "react-native";
import { DIRECTIONS_MESSAGES, DIRECTIONS_STRIP_LINE_HEIGHT, DIRECTIONS_STRIP_MAX_SHARE, DIRECTIONS_STRIP_TEXT_LINES, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import TextLink from "../../shared/TextLink";

interface DirectionsMapStripProps {
  faction: PlayerFaction;
  from: ResolvedEnd | null;
  to: ResolvedEnd;
  /** undefined until there's a start; null when no route connects the ends. */
  directions: Directions | null | undefined;
  walkStatus: WalkStatus;
  isPlanning: boolean;
  onRetryWalk: () => void;
  /** 1-based; null when none is picked. */
  step: number | null;
  onPrev: () => void;
  onNext: () => void;
  onWholeRoute: () => void;
  /** The line saying which step this is, so a screen reader can be taken to it when a step is shown from the steps. */
  stepLineRef: Ref<ComponentRef<typeof View>>;
}

/**
 * Under the map: the picked step (or how many there are) with Previous and Next to walk the route a leg at a time, and the
 * states the steps have too: finding the route, the walking routes failing to load, no route, no start. At large text the
 * words stack over the buttons, and give way (scrolling) before they take the map's room. The words keep room for two lines and
 * the outline while the route is found has the loaded strip's shape, so the strip (and so the map above it) keeps its height as
 * the route arrives and the steps are walked.
 */
export default function DirectionsMapStrip({ faction, from, to, directions, walkStatus, isPlanning, onRetryWalk, step, onPrev, onNext, onWholeRoute, stepLineRef }: DirectionsMapStripProps) {
  const { colors, spacing, fontSize } = useTheme();
  const isLargeText = useLargeText();
  const { height, fontScale } = useWindowDimensions();
  const { bottom } = useSafeAreaInsets();
  const lineHeight = fontSize.md * DIRECTIONS_STRIP_LINE_HEIGHT;
  const headingLineHeight = fontSize.sm * DIRECTIONS_STRIP_LINE_HEIGHT;
  const text = { fontSize: fontSize.md, lineHeight, color: colors.foreground } as const;
  const buttonStyle = isLargeText ? undefined : { flex: 1 };
  const steps = directions?.steps ?? [];
  const total = steps.length;
  const picked = step !== null && step <= total ? steps[step - 1] : null;
  const textBlock = { minHeight: Math.ceil((headingLineHeight + lineHeight * DIRECTIONS_STRIP_TEXT_LINES) * fontScale) } as const;
  let body;
  if (!from) body = <Text style={text}>{DIRECTIONS_COPY.needStart}</Text>;
  else if (isPlanning || walkStatus === WALK_STATUS.loading) {
    body = (
      <LoadingRegion label={DIRECTIONS_MESSAGES.planning} testID={DIRECTIONS_TEST_IDS.stripPlanning}>
        <View style={{ gap: spacing.sm }}>
          <View style={{ gap: spacing.sm }}>
            <View style={textBlock}>
              <Skeleton height={headingLineHeight * fontScale} width="40%" />
              <Skeleton height={lineHeight * fontScale} width="70%" />
            </View>
            <Skeleton height={MIN_TOUCH_TARGET} width="100%" />
          </View>
          <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
        </View>
      </LoadingRegion>
    );
  } else if (!directions) body = <Text style={text}>{DIRECTIONS_COPY.noRoute(from.title, to.title, FACTION_NAME[faction])}</Text>;
  else {
    body = (
      <View style={{ gap: spacing.sm }}>
        {walkStatus === WALK_STATUS.outdated ? <Banner message={DIRECTIONS_COPY.walkAppOutdated} tone="warning" /> : null}
        {walkStatus === WALK_STATUS.error ? <Banner actions={[{ label: DIRECTIONS_COPY.retry, onPress: onRetryWalk }]} message={DIRECTIONS_COPY.walkLoadFailed} tone="warning" /> : null}
        <View style={{ gap: spacing.sm }}>
          <View accessible={picked !== null} accessibilityLabel={picked && step !== null ? DIRECTIONS_MESSAGES.stepLabel(step, total, picked.text) : undefined} ref={stepLineRef} style={textBlock}>
            <Text style={{ fontSize: fontSize.sm, lineHeight: headingLineHeight, color: colors.mutedForeground }}>{picked && step !== null ? DIRECTIONS_MESSAGES.stepOfTotal(step, total) : DIRECTIONS_MESSAGES.stepCount(total)}</Text>
            {picked ? <Text style={text}>{picked.text}</Text> : null}
          </View>
          {total > 1 ? (
            <View style={{ flexDirection: isLargeText ? "column" : "row", gap: spacing.sm }}>
              <LoadingButton disabled={step === null || step <= 1} onPress={onPrev} style={buttonStyle} testID={DIRECTIONS_TEST_IDS.prev} variant="secondary">
                {DIRECTIONS_MESSAGES.prev}
              </LoadingButton>
              <LoadingButton disabled={step !== null && step >= total} onPress={onNext} style={buttonStyle} testID={DIRECTIONS_TEST_IDS.next} variant="secondary">
                {DIRECTIONS_MESSAGES.next}
              </LoadingButton>
            </View>
          ) : null}
        </View>
        <TextLink isAction isSmall label={DIRECTIONS_MESSAGES.wholeRoute} onPress={onWholeRoute} testID={DIRECTIONS_TEST_IDS.wholeRoute} />
      </View>
    );
  }
  return (
    <ScrollView
      contentContainerStyle={{ gap: spacing.xs, padding: spacing.md, paddingBottom: spacing.md + bottom }}
      style={{ flexGrow: 0, maxHeight: height * DIRECTIONS_STRIP_MAX_SHARE, borderTopWidth: 1, borderTopColor: colors.border, backgroundColor: colors.card }}
      testID={DIRECTIONS_TEST_IDS.strip}
    >
      {body}
    </ScrollView>
  );
}
