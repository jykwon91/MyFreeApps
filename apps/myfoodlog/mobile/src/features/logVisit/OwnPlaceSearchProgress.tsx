import { LoadingRegion, SectionError, TextLineSkeleton, useTheme } from "@platform/mobile";
import { PLACE_STEP_COPY } from "../../constants/logVisit";

interface OwnPlaceSearchProgressProps {
  /** A later page of the owner's places is loading. */
  isLoading: boolean;
  /** A page failed to load: the search covers only the places loaded so far. */
  isFailed: boolean;
  onRetry: () => void;
}

/** Under the matches while the rest of the owner's places are searched: a loading sign, or what went wrong with a retry. */
export default function OwnPlaceSearchProgress({ isLoading, isFailed, onRetry }: OwnPlaceSearchProgressProps) {
  const { fontSize } = useTheme();
  if (isFailed) {
    return <SectionError message={PLACE_STEP_COPY.yourPlacesFailed} onRetry={onRetry} retryLabel={PLACE_STEP_COPY.retry} retryingLabel={PLACE_STEP_COPY.retrying} />;
  }
  if (!isLoading) return null;
  return (
    <LoadingRegion label={PLACE_STEP_COPY.loadingYourPlaces}>
      <TextLineSkeleton fontSize={fontSize.sm} width="50%" />
    </LoadingRegion>
  );
}
