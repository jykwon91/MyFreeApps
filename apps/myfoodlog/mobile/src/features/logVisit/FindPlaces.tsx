import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import { Banner, LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import type { FindPlacesState } from "../../types/FindPlacesState";
import CandidateResults from "./CandidateResults";

interface FindPlacesProps {
  state: FindPlacesState;
  onFind: () => void;
  onPick: (candidate: PlaceCandidate) => void;
  isOnline: boolean;
}

/** "Find places near me": the one place the phone's position is used, and only for the tap. */
export default function FindPlaces({ state, onFind, onPick, isOnline }: FindPlacesProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.sm }}>
      <LoadingButton disabled={!isOnline} isLoading={state.status === "busy"} loadingText={PLACE_STEP_COPY.findingPlaces} onPress={onFind} testID={TEST_IDS.findPlaces}>
        {PLACE_STEP_COPY.findPlaces}
      </LoadingButton>
      {isOnline ? null : <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{PLACE_STEP_COPY.offlineLookup}</Text>}
      {state.status === "failed" ? <Banner message={state.message} tone="warning" /> : null}
      {state.status === "done" ? <CandidateResults attribution={state.attribution} heading={PLACE_STEP_COPY.nearbyHeading} items={state.items} onPick={onPick} /> : null}
    </View>
  );
}
