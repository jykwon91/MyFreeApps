import { RACE_FACTION_ORDER } from "@mygamingassistant/api-client/wow/data/races/racesConfig";
import { RACES_COPY } from "@mygamingassistant/api-client/wow/data/races/racesCopy";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { RACE_ROW_CLASS_ICON_SIZE, RACES_SKELETON_ROWS } from "../../../constants/wowRaces";

/** Stands in for the list: faction chips, the Filters button, the count, then a heading and rows per faction. */
export default function RacesSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion label={RACES_COPY.loading} style={{ gap: spacing.lg }}>
      <View style={{ flexDirection: "row", gap: spacing.sm }}>
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
        <Skeleton height={MIN_TOUCH_TARGET} width="30%" />
      </View>
      <Skeleton height={MIN_TOUCH_TARGET} width="25%" />
      <Skeleton height={fontSize.sm} width="40%" />
      {RACE_FACTION_ORDER.map((faction) => (
        <View key={faction} style={{ gap: spacing.lg }}>
          <Skeleton height={fontSize.sm} width="20%" />
          {Array.from({ length: RACES_SKELETON_ROWS }, (_, index) => (
            <View key={index} style={{ gap: spacing.xs }}>
              <Skeleton height={fontSize.md} width="40%" />
              <Skeleton height={RACE_ROW_CLASS_ICON_SIZE} width="60%" />
              <Skeleton height={fontSize.sm} width="70%" />
            </View>
          ))}
        </View>
      ))}
    </LoadingRegion>
  );
}
