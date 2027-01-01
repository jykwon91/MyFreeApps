import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAPS_MESSAGES } from "../../constants/gameBoard";
import { MAP_CARD_PICTURE_SIZE, MAP_SKELETON_ROWS } from "../../constants/mapBoardLayout";
import { useMapColumns } from "../../hooks/useMapColumns";

/** Stands in for the map grid: a card a column, each a picture and a name. */
export default function MapsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  const columns = useMapColumns();
  return (
    <LoadingRegion label={MAPS_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: MAP_SKELETON_ROWS }, (_, row) => (
        <View key={row} style={{ flexDirection: "row", gap: spacing.md }}>
          {Array.from({ length: columns }, (_, column) => (
            <View
              key={column}
              testID="map-skeleton-card"
              style={{ flex: 1, alignItems: "center", gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
            >
              <Skeleton borderRadius={radius.sm} height={MAP_CARD_PICTURE_SIZE} width={MAP_CARD_PICTURE_SIZE} />
              <Skeleton height={fontSize.md} width="50%" />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
