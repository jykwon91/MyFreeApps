import { MIN_TOUCH_TARGET, Skeleton } from "@platform/mobile";
import PetIntroSkeleton from "./PetIntroSkeleton";
import PetRowSkeleton from "./PetRowSkeleton";

/** The family field, the intro, then folded abilities. */
export default function AbilitiesSkeleton({ rows }: { rows: number }) {
  return (
    <>
      <Skeleton height={MIN_TOUCH_TARGET} />
      <PetIntroSkeleton />
      {Array.from({ length: rows }, (_, index) => (
        <PetRowSkeleton key={index} lines={0} />
      ))}
    </>
  );
}
