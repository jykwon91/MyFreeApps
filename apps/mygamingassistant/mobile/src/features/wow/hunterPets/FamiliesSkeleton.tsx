import PetIntroSkeleton from "./PetIntroSkeleton";
import PetRowSkeleton from "./PetRowSkeleton";

/** The intro, then families as cards with their three lines. */
export default function FamiliesSkeleton({ rows }: { rows: number }) {
  return (
    <>
      <PetIntroSkeleton />
      {Array.from({ length: rows }, (_, index) => (
        <PetRowSkeleton isCard key={index} lines={3} />
      ))}
    </>
  );
}
