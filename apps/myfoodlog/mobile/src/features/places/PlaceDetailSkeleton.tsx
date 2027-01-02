import { LoadingRegion, TextLineSkeleton, useTheme } from "@platform/mobile";

/** Stands in for a place's name and address while it loads. */
export default function PlaceDetailSkeleton() {
  const { spacing, fontSize } = useTheme();
  return (
    <LoadingRegion style={{ gap: spacing.sm }}>
      <TextLineSkeleton fontSize={fontSize.xl} fontWeight="600" width="60%" />
      <TextLineSkeleton fontSize={fontSize.sm} width="45%" />
    </LoadingRegion>
  );
}
