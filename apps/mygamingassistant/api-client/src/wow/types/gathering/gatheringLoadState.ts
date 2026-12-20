import type { RetryableLoad } from "../shared/retryableLoad";

/** A gathering guide's generated data while it loads; a failed load is asked for again in place. */
export type GatheringLoadState<T> = RetryableLoad<T>;
