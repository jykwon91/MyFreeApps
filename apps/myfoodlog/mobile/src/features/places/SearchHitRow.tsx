import { REACTION_LABEL } from "@myfoodlog/api-client/constants/reactions";
import type { SearchHit } from "@myfoodlog/api-client/types/search/search-hit";
import { MIN_TOUCH_TARGET, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Pressable, Text } from "react-native";
import { PLACES_COPY } from "../../constants/places";
import { formatVisitDay } from "../../utils/formatVisitDay";

/** A dish (or a visit that matched by its notes) with its place and day. Opens the place. */
export default function SearchHitRow({ hit }: { hit: SearchHit }) {
  const { colors, spacing, fontSize } = useTheme();
  const router = useRouter();
  const reaction = hit.dish_reaction ?? hit.visit_reaction;
  const title = hit.dish_name ?? PLACES_COPY.unknownDish;
  const detail = [hit.place_name, formatVisitDay(hit.visited_at), reaction === null ? null : REACTION_LABEL[reaction]].filter((part) => part !== null && part !== "").join(" · ");
  return (
    <Pressable
      accessibilityLabel={`${title}, ${detail}`}
      accessibilityRole="button"
      onPress={() => router.push(`/place/${hit.place_id}`)}
      style={({ pressed }) => ({ minHeight: MIN_TOUCH_TARGET, justifyContent: "center", paddingVertical: spacing.sm, borderBottomWidth: 1, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 })}
    >
      <Text style={{ color: colors.foreground, fontSize: fontSize.md, fontWeight: "500" }}>{title}</Text>
      <Text style={{ color: colors.mutedForeground, fontSize: fontSize.sm }}>{detail}</Text>
    </Pressable>
  );
}
