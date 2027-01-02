import { LIST_STATE_LABEL } from "@myfoodlog/api-client/constants/listStates";
import type { Place } from "@myfoodlog/api-client/types/place/place";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Pressable, Text } from "react-native";
import { PLACES_COPY } from "../../constants/places";
import { TEST_IDS } from "../../constants/testIds";
import { candidateDetail } from "../../utils/candidateDetail";

/** A place in the list: its name, where and what it is, and which list it's on. Opens its page. */
export default function PlaceRow({ place }: { place: Place }) {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const detail = [candidateDetail(place.address, place.cuisine), place.list_state === null ? null : LIST_STATE_LABEL[place.list_state]].filter((part) => part !== null).join(" · ");
  return (
    <Pressable
      accessibilityLabel={`${PLACES_COPY.openPlace(place.name)}${detail === "" ? "" : `, ${detail}`}`}
      accessibilityRole="button"
      onPress={() => router.push(`/place/${place.id}`)}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 })}
      testID={TEST_IDS.placeRow(place.id)}
    >
      <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "500" }}>{place.name}</Text>
      {detail === "" ? null : <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{detail}</Text>}
    </Pressable>
  );
}
