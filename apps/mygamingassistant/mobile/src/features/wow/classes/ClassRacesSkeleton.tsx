import { CLASS_RACES_SKELETON_COUNT } from "@mygamingassistant/api-client/wow/data/classes/classesConfig";
import { LoadingRegion, MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import { CLASS_MESSAGES } from "../../../constants/wowClasses";

/** Stands in for the race chips: a wrapping row of chip-sized bars. */
export default function ClassRacesSkeleton() {
  const { spacing } = useTheme();
  return (
    <LoadingRegion label={CLASS_MESSAGES.loadingRaces} style={{ flexDirection: "row", flexWrap: "wrap", gap: spacing.sm }}>
      {Array.from({ length: CLASS_RACES_SKELETON_COUNT }, (_, index) => (
        <Skeleton height={MIN_TOUCH_TARGET} key={index} width="30%" />
      ))}
    </LoadingRegion>
  );
}
