import type { DirectionStep, StepKind } from "@mygamingassistant/api-client/wow/worldMap/directions";
import { DIRECTIONS_COPY } from "@mygamingassistant/api-client/wow/data/worldMap/directionsCopy";
import { useTheme } from "@platform/mobile";
import Anchor from "lucide-react-native/icons/anchor";
import Footprints from "lucide-react-native/icons/footprints";
import Plane from "lucide-react-native/icons/plane";
import Ship from "lucide-react-native/icons/ship";
import TramFront from "lucide-react-native/icons/tram-front";
import type { ComponentType } from "react";
import { Text, View } from "react-native";
import { DIRECTION_STEP_BADGE_SIZE, DIRECTION_STEP_ICON_SIZE, DIRECTIONS_MESSAGES, DIRECTIONS_TEST_IDS } from "../../../../constants/wowDirections";
import Disclosure from "../../shared/Disclosure";
import TextLink from "../../shared/TextLink";
import InsideRunBlock from "./InsideRunBlock";

const STEP_ICON: Readonly<Record<StepKind, ComponentType<{ color: string; size: number }>>> = {
  walk: Footprints,
  fly: Plane,
  boat: Ship,
  zeppelin: Anchor,
  tram: TramFront,
};

interface DirectionStepRowProps {
  step: DirectionStep;
  /** 1-based. */
  number: number;
  total: number;
  /** Shows this step's leg on the map. */
  onShowOnMap: () => void;
}

/** One numbered step: how you go, then (when the walk follows the ground) its inside stretches and its turn-by-turn lines. */
export default function DirectionStepRow({ step, number, total, onShowOnMap }: DirectionStepRowProps) {
  const { colors, spacing, fontSize } = useTheme();
  const Icon = STEP_ICON[step.kind];
  return (
    <View style={{ flexDirection: "row", gap: spacing.md }} testID={DIRECTIONS_TEST_IDS.step}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{ width: DIRECTION_STEP_BADGE_SIZE, height: DIRECTION_STEP_BADGE_SIZE, borderRadius: DIRECTION_STEP_BADGE_SIZE / 2, alignItems: "center", justifyContent: "center", backgroundColor: colors.muted }}
      >
        <Text style={{ fontSize: fontSize.sm, fontWeight: "600", color: colors.primary }}>{number}</Text>
      </View>
      <View style={{ flex: 1, gap: spacing.sm }}>
        <View accessible accessibilityLabel={DIRECTIONS_MESSAGES.stepLabel(number, total, step.text)} style={{ flexDirection: "row", gap: spacing.sm }}>
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ paddingTop: spacing.xs }}>
            <Icon color={colors.mutedForeground} size={DIRECTION_STEP_ICON_SIZE} />
          </View>
          <Text style={{ flex: 1, fontSize: fontSize.md, color: colors.foreground }}>{step.text}</Text>
        </View>
        <TextLink accessibilityLabel={DIRECTIONS_MESSAGES.showStepOnMapLabel(number, DIRECTIONS_COPY.showOnMap)} isAction isSmall label={DIRECTIONS_COPY.showOnMap} onPress={onShowOnMap} testID={DIRECTIONS_TEST_IDS.showStepOnMap} />
        {step.inside?.map((run) => <InsideRunBlock key={run.firstStep} destination={step.place.label} run={run} />)}
        {step.detail && step.detail.length > 0 ? (
          <Disclosure label={DIRECTIONS_COPY.stepByStep(step.detail.length)}>
            {step.detail.map((line, i) => (
              <Text key={`${i}-${line}`} style={{ fontSize: fontSize.md, color: colors.foreground }}>
                {`${i + 1}. ${line}`}
              </Text>
            ))}
          </Disclosure>
        ) : null}
      </View>
    </View>
  );
}
