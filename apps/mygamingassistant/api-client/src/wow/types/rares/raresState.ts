import type { RARES_STATUS } from "../../data/rares/raresConfig";
import type { RetryableLoad } from "../shared/retryableLoad";
import type { RaresData } from "./raresData";

/** The rares data's load state (its own lazy chunks); `idle` until something wants it. */
export type RaresState = RetryableLoad<RaresData> | { status: typeof RARES_STATUS.idle };
