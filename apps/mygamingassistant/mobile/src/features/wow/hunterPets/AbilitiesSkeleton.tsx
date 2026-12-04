import { MIN_TOUCH_TARGET, Skeleton, useTheme } from "@platform/mobile";
import PetIntroSkeleton from "./PetIntroSkeleton";
import PetRowSkeleton from "./PetRowSkeleton";

/** The family field, the heading, then folded abilities. */
export default function AbilitiesSkeleton({ rows }: { rows: number }) {
  const { fontSize } = useTheme();
  return (
    <>
      <Skeleton height={MIN_TOUCH_TARGET} />
      <Skeleton height={fontSize.lg} width="50%" />
      <PetIntroSkeleton />
      {Array.from({ length: rows }, (_, index) => (
        <PetRowSkeleton key={index} lines={1} />
      ))}
    </>
  );
}
