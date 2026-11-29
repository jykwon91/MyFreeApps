import type { PromiseRejectionTrackerOptions } from "./PromiseRejectionTrackerOptions";

/** The part of the `HermesInternal` global the reporter uses. React Native types it only as `{}`. */
export interface HermesInternalLike {
  enablePromiseRejectionTracker?: (options: PromiseRejectionTrackerOptions) => void;
}
