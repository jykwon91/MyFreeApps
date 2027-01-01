import { FULL_SWIPE_RATIO } from "../constants/swipe";

/**
 * Whether a row dragged `distance` points to the left of where it sits is far enough across to delete.
 * Unmeasured rows never are. A worklet: the swipe checks it on the UI thread as the finger moves.
 */
export function isFullSwipe(distance: number, rowWidth: number): boolean {
  "worklet";
  return rowWidth > 0 && distance >= rowWidth * FULL_SWIPE_RATIO;
}
