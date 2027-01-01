import type { ReactNode } from "react";

export interface SkeletonOverProps {
  /** The invisible content that gives the bar its size: the real controls' text and boxes, laid out and not seen. */
  children: ReactNode;
  testID?: string;
}
