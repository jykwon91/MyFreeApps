import PetIntroSkeleton from "./PetIntroSkeleton";
import PetRowSkeleton from "./PetRowSkeleton";

/** The tag and intro, then families with their three lines. */
export default function FamiliesSkeleton({ rows }: { rows: number }) {
  return (
    <>
      <PetIntroSkeleton />
      {Array.from({ length: rows }, (_, index) => (
        <PetRowSkeleton key={index} lines={3} />
      ))}
    </>
  );
}
