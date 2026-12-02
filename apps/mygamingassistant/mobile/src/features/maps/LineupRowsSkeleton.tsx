import { LoadingRegion } from "@platform/mobile";
import { MAP_BOARD_MESSAGES } from "../../constants/gameBoard";
import LineupSkeletonRows from "./LineupSkeletonRows";

/** The lineup rows while a filter loads. */
export default function LineupRowsSkeleton() {
  return (
    <LoadingRegion label={MAP_BOARD_MESSAGES.loading}>
      <LineupSkeletonRows />
    </LoadingRegion>
  );
}
