import { LIST_STATE, LIST_STATE_LABEL } from "@myfoodlog/api-client/constants/listStates";
import { useUpdatePlaceMutation } from "@myfoodlog/api-client/store/placesApi";
import type { ListState } from "@myfoodlog/api-client/types/place/list-state";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import { ChipButton, useTheme, useToast } from "@platform/mobile";
import { View } from "react-native";
import { PLACE_DETAIL_COPY } from "../../constants/places";
import { TEST_IDS } from "../../constants/testIds";

/** Whether this place is on the go-back or the skip list; tapping the one it is on takes it off. Saved at once, and says so. */
export default function PlaceListState({ place }: { place: Place }) {
  const { spacing } = useTheme();
  const { showToast } = useToast();
  const [update, { isLoading }] = useUpdatePlaceMutation();

  async function choose(next: ListState): Promise<void> {
    try {
      await update({ placeId: place.id, changes: { list_state: place.list_state === next ? null : next } }).unwrap();
      showToast(PLACE_DETAIL_COPY.listSaved, "success");
    } catch {
      showToast(PLACE_DETAIL_COPY.listFailed, "error");
    }
  }

  return (
    <View accessibilityLabel={PLACE_DETAIL_COPY.listLabel} accessibilityRole="radiogroup" style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {[LIST_STATE.GO_BACK, LIST_STATE.SKIP].map((state) => (
        <View key={state} testID={TEST_IDS.placeListState(state)}>
          <ChipButton disabled={isLoading} isChecked={place.list_state === state} isSingleChoice label={LIST_STATE_LABEL[state]} onPress={() => void choose(state)} />
        </View>
      ))}
    </View>
  );
}
