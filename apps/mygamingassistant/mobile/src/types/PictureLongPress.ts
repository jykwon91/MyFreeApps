import type { ScreenPoint } from "./ScreenPoint";

/** A zoomable picture's long press: how long to hold, and what it does at the canvas point held. */
export interface PictureLongPress {
  minDuration: number;
  onLongPress: (at: ScreenPoint) => void;
}
