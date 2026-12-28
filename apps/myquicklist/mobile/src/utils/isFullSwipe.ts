import { FULL_SWIPE_RATIO } from "../constants/swipe";

/** Whether a row released `distance` points to the left of where it sits was swiped far enough to delete. Unmeasured rows never are. */
export function isFullSwipe(distance: number, rowWidth: number): boolean {
  return rowWidth > 0 && distance >= rowWidth * FULL_SWIPE_RATIO;
}
