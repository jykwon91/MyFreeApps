import { REACTION_LABEL } from "@myfoodlog/api-client/constants/reactions";
import { useListDishesQuery } from "@myfoodlog/api-client/store/dishesApi";
import { useListVisitMediaQuery } from "@myfoodlog/api-client/store/mediaApi";
import type { Visit } from "@myfoodlog/api-client/types/visit/visit";
import { MIN_TOUCH_TARGET, Thumbnail, useTheme } from "@platform/mobile";
import { useRouter } from "expo-router";
import { Pressable, Text, View } from "react-native";
import { VISIT_CARD_COPY } from "../../constants/places";
import { TEST_IDS } from "../../constants/testIds";
import { formatVisitDate } from "../../utils/formatVisitDate";
import PlaceName from "./PlaceName";

interface VisitCardProps {
  visit: Visit;
  /** Names the place (a tap opens it): for a list of visits across places. On a place's own screen it would only repeat the title. */
  showPlace: boolean;
}

const PHOTO_SIZE = 96;

/** One visit: when, how it went, what was eaten, the notes and the photos. Its dishes and photos load on their own. */
export default function VisitCard({ visit, showPlace }: VisitCardProps) {
  const { colors, spacing, radius, fontSize } = useTheme();
  const router = useRouter();
  const dishes = useListDishesQuery(visit.id);
  const media = useListVisitMediaQuery(visit.id);
  const photos = (media.data ?? []).filter((photo) => photo.thumb_url !== null);
  const muted = { color: colors.mutedForeground, fontSize: fontSize.sm } as const;
  return (
    <View style={{ gap: spacing.sm, padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border }} testID={TEST_IDS.visitCard(visit.id)}>
      {showPlace ? (
        <Pressable accessibilityRole="button" onPress={() => router.push({ pathname: "/place/[id]", params: { id: visit.place_id } })} style={{ minHeight: MIN_TOUCH_TARGET, justifyContent: "center" }}>
          <PlaceName placeId={visit.place_id} style={{ color: colors.foreground, fontSize: fontSize.lg, fontWeight: "600" }} />
        </Pressable>
      ) : null}
      <Text style={muted}>
        {[formatVisitDate(visit.visited_at, visit.local_tz), visit.reaction === null ? null : REACTION_LABEL[visit.reaction]].filter((part) => part !== null && part !== "").join(" · ")}
      </Text>
      {dishes.isError ? <Text style={muted}>{VISIT_CARD_COPY.dishesLoadFailed}</Text> : null}
      {(dishes.data ?? []).map((dish) => (
        <Text key={dish.id} style={{ color: colors.foreground, fontSize: fontSize.md }}>
          {dish.reaction === null ? dish.name : `${dish.name} · ${REACTION_LABEL[dish.reaction]}`}
        </Text>
      ))}
      {visit.notes === null ? null : <Text style={{ color: colors.foreground, fontSize: fontSize.sm }}>{visit.notes}</Text>}
      {visit.would_return === null ? null : <Text style={muted}>{visit.would_return ? VISIT_CARD_COPY.wouldReturnYes : VISIT_CARD_COPY.wouldReturnNo}</Text>}
      {photos.length === 0 ? null : (
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
          {photos.map((photo, index) => (
            <Thumbnail
              accessibilityLabel={VISIT_CARD_COPY.photoLabel(index + 1, photos.length)}
              failedMessage={VISIT_CARD_COPY.photosLoadFailed}
              key={photo.id}
              onRetry={() => void media.refetch()}
              retryLabel={VISIT_CARD_COPY.retryPhotos}
              source={{ uri: photo.thumb_url ?? undefined }}
              style={{ width: PHOTO_SIZE, height: PHOTO_SIZE, borderRadius: radius.md, backgroundColor: colors.muted }}
              testID={`visit-photo-${photo.id}`}
            />
          ))}
        </View>
      )}
    </View>
  );
}

