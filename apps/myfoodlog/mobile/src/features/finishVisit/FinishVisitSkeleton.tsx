import { LoadingRegion, TextLineSkeleton, useTheme } from "@platform/mobile";

/** Stands in for the place, the voice button and the notes while the visit loads. */
export default function FinishVisitSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion style={{ gap: spacing.lg }}>
      <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="55%" />
      <TextLineSkeleton fontSize={fontSize.xl} width="100%" />
      <TextLineSkeleton fontSize={fontSize.md} width="100%" />
      <TextLineSkeleton fontSize={fontSize.xl} width="100%" />
    </LoadingRegion>
  );
}
