import { apiErrorParts } from "@platform/core/utils/apiErrorParts";
import { PLACE_STEP_COPY } from "../constants/logVisit";
import type { LookupFailure } from "../types/LookupFailure";

const DAILY_LIMIT_STATUS = 429;

export function lookupFailureOf(error: unknown): LookupFailure {
  return apiErrorParts(error).status === DAILY_LIMIT_STATUS ? "daily-limit" : "unavailable";
}

export function lookupFailureMessage(failure: LookupFailure): string {
  return failure === "daily-limit" ? PLACE_STEP_COPY.dailyLimit : PLACE_STEP_COPY.lookupFailed;
}
