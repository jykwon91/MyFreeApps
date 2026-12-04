import { Skeleton, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PET_ICON_SIZE } from "../../../constants/wowHunterPets";

/** An icon beside a name and the lines under it. */
export default function PetRowSkeleton({ lines }: { lines: number }) {
  const { spacing, fontSize } = useTheme();
  return (
    <View style={{ flexDirection: "row", gap: spacing.sm }}>
      <Skeleton height={PET_ICON_SIZE} width={PET_ICON_SIZE} />
      <View style={{ flex: 1, gap: spacing.xs }}>
        <Skeleton height={fontSize.md} width="40%" />
        {Array.from({ length: lines }, (_, index) => (
          <Skeleton height={fontSize.sm} key={index} width="75%" />
        ))}
      </View>
    </View>
  );
}
