import type { DRAIN_STEP } from "../constants/drainStep";

export type DrainStep = (typeof DRAIN_STEP)[keyof typeof DRAIN_STEP];
