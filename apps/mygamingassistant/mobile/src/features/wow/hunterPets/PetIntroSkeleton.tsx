import { Skeleton, useTheme } from "@platform/mobile";

/** The heading, source tag and sentence over a list. */
export default function PetIntroSkeleton() {
  const { fontSize } = useTheme();
  return (
    <>
      <Skeleton height={fontSize.lg} width="50%" />
      <Skeleton height={fontSize.xl} width="30%" />
      <Skeleton height={fontSize.sm} width="95%" />
      <Skeleton height={fontSize.sm} width="70%" />
    </>
  );
}
