import { PLACE_NAME_MAX_LENGTH, PLACE_SEARCH_MIN_LENGTH } from "@myfoodlog/api-client/constants/limits";
import { useSearchPlacesMutation } from "@myfoodlog/api-client/store/placesApi";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import type { PlaceCreateRequest } from "@myfoodlog/api-client/types/place/place-create-request";
import type { PlaceCandidate } from "@myfoodlog/api-client/types/place/place-candidate";
import type { PlaceLookupResponse } from "@myfoodlog/api-client/types/place/place-lookup-response";
import { characterCount } from "@platform/core/utils/characterCount";
import { Banner, SearchField, useTheme } from "@platform/mobile";
import { useState } from "react";
import { View } from "react-native";
import { PLACE_STEP_COPY } from "../../constants/logVisit";
import { lookupFailureMessage, lookupFailureOf } from "../../utils/lookupFailureOf";
import { useOutbox } from "../outbox/useOutbox";
import CandidateResults from "./CandidateResults";
import OwnPlaceResults from "./OwnPlaceResults";

interface PlaceSearchProps {
  onPickSaved: (place: Place) => void;
  onPickPending: (request: PlaceCreateRequest) => void;
  onPickCandidate: (candidate: PlaceCandidate) => void;
}

/**
 * Typed place search: the owner's own places filter as they type; OpenStreetMap is asked only when they press Search, since each
 * lookup spends one of the day's. It sends the words alone, never where the phone is.
 */
export default function PlaceSearch({ onPickSaved, onPickPending, onPickCandidate }: PlaceSearchProps) {
  const { spacing } = useTheme();
  const { isOnline } = useOutbox();
  const [search, lookup] = useSearchPlacesMutation();
  const [query, setQuery] = useState("");
  const [found, setFound] = useState<PlaceLookupResponse | null>(null);
  const [failure, setFailure] = useState<string | null>(null);

  async function submit(): Promise<void> {
    const words = query.trim();
    if (words.length < PLACE_SEARCH_MIN_LENGTH) return;
    setFailure(null);
    if (!isOnline) {
      setFailure(PLACE_STEP_COPY.offlineLookup);
      return;
    }
    try {
      setFound(await search(words).unwrap());
    } catch (error) {
      setFound(null);
      setFailure(lookupFailureMessage(lookupFailureOf(error)));
    }
  }

  return (
    <View style={{ gap: spacing.md }}>
      <SearchField
        accessibilityHint={PLACE_STEP_COPY.searchHint}
        accessibilityLabel={PLACE_STEP_COPY.searchLabel}
        counter={characterCount(query, PLACE_NAME_MAX_LENGTH)}
        editable={!lookup.isLoading}
        maxLength={PLACE_NAME_MAX_LENGTH}
        onChangeText={(text) => {
          setQuery(text);
          setFound(null);
        }}
        onClear={() => {
          setQuery("");
          setFound(null);
          setFailure(null);
        }}
        onSubmit={() => void submit()}
        placeholder={lookup.isLoading ? PLACE_STEP_COPY.searching : PLACE_STEP_COPY.searchPlaceholder}
        value={query}
      />
      <OwnPlaceResults onPick={onPickSaved} onPickPending={onPickPending} query={query} />
      {failure === null ? null : <Banner message={failure} tone="warning" />}
      {found === null ? null : <CandidateResults attribution={found.attribution} heading={PLACE_STEP_COPY.searchResultsHeading} items={found.items} onPick={onPickCandidate} />}
    </View>
  );
}

