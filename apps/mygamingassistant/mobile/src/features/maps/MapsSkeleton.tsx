import { LoadingRegion, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { MAPS_MESSAGES } from "../../constants/gameBoard";

const ROW_COUNT = 3;

/** Stands in for the map grid: two cards a row, each a picture and a name. */
export default function MapsSkeleton() {
  const { colors, spacing, radius, fontSize } = useTheme();
  return (
    <LoadingRegion label={MAPS_MESSAGES.loading} style={{ gap: spacing.md }}>
      {Array.from({ length: ROW_COUNT }, (_, row) => (
        <View key={row} style={{ flexDirection: "row", gap: spacing.md }}>
          {[0, 1].map((column) => (
            <View
              key={column}
              style={{ flex: 1, alignItems: "center", gap: spacing.sm, padding: spacing.md, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
            >
              <Skeleton borderRadius={radius.sm} height={48} width={48} />
              <Skeleton height={fontSize.sm} width="50%" />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
