import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import type { DraftPlace } from "../../types/DraftPlace";
import { candidateDetail } from "../../utils/candidateDetail";

interface ChosenPlaceProps {
  place: DraftPlace;
  onChange: () => void;
  disabled: boolean;
}

/** The place picked for this visit, with a way to pick another. */
export default function ChosenPlace({ place, onChange, disabled }: ChosenPlaceProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const details = place.kind === "saved" ? place.place : place.request;
  return (
    <View style={{ gap: spacing.sm }}>
      <View accessibilityLabel={`${PLACE_STEP_COPY.chosen}: ${details.name}`} accessible style={{ padding: spacing.md, gap: spacing.xs, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }}>
        <Text style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "600" }}>{details.name}</Text>
        {candidateDetail(details.address, details.cuisine) === null ? null : (
          <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{candidateDetail(details.address, details.cuisine)}</Text>
        )}
      </View>
      <LoadingButton disabled={disabled} onPress={onChange} testID={TEST_IDS.changePlace} variant="secondary">
        {PLACE_STEP_COPY.change}
      </LoadingButton>
    </View>
  );
}
