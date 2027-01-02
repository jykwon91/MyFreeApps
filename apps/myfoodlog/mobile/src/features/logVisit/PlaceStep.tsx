import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import { LoadingButton, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { TEST_IDS } from "../../constants/testIds";
import { useFindPlaces } from "../../hooks/useFindPlaces";
import type { DraftPlace } from "../../types/DraftPlace";
import { newClientId } from "../../utils/newClientId";
import type { ManualPlaceInput } from "../../types/ManualPlaceInput";
import { candidateRequest, manualRequest } from "../../utils/placeCandidateRequest";
import { useOutbox } from "../outbox/useOutbox";
import ChosenPlace from "./ChosenPlace";
import FindPlaces from "./FindPlaces";
import ManualPlaceForm from "./ManualPlaceForm";
import PlaceSearch from "./PlaceSearch";

interface PlaceStepProps {
  place: DraftPlace | null;
  onChange: (place: DraftPlace | null) => void;
  disabled: boolean;
}

/** Picks the visit's place: near the owner (on a tap), by name, from their own places, or typed in. */
export default function PlaceStep({ place, onChange, disabled }: PlaceStepProps) {
  const { spacing } = useTheme();
  const { isOnline } = useOutbox();
  const { state, find } = useFindPlaces();
  const [isAddingYourself, setIsAddingYourself] = useState(false);

  if (place !== null) return <ChosenPlace disabled={disabled} onChange={() => onChange(null)} place={place} />;

  const pickCandidate = (candidate: PlaceCandidate): void => onChange({ kind: "new", request: candidateRequest(candidate, newClientId()) });
  const pickSaved = (saved: Place): void => onChange({ kind: "saved", place: saved });
  const pickPending = (request: PlaceCreateRequest): void => onChange({ kind: "new", request });
  const addYourself = (input: ManualPlaceInput): void => onChange({ kind: "new", request: manualRequest(input, newClientId()) });

  if (isAddingYourself) return <ManualPlaceForm onCancel={() => setIsAddingYourself(false)} onSubmit={addYourself} />;

  return (
    <View style={{ gap: spacing.lg }}>
      <FindPlaces isOnline={isOnline} onFind={() => void find()} onPick={pickCandidate} state={state} />
      <PlaceSearch onPickCandidate={pickCandidate} onPickPending={pickPending} onPickSaved={pickSaved} />
      <LoadingButton onPress={() => setIsAddingYourself(true)} testID={TEST_IDS.addPlaceYourself} variant="secondary">
        {PLACE_STEP_COPY.addYourself}
      </LoadingButton>
    </View>
  );
}
