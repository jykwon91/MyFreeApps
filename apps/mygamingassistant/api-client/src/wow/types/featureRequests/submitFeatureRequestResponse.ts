import type { ClarifyVerdictResponse } from "./clarifyVerdictResponse";
import type { DuplicateVerdictResponse } from "./duplicateVerdictResponse";
import type { NewVerdictResponse } from "./newVerdictResponse";
import type { RejectedVerdictResponse } from "./rejectedVerdictResponse";

/** The submit answer, discriminated on `verdict`. */
export type SubmitFeatureRequestResponse =
  | NewVerdictResponse
  | DuplicateVerdictResponse
  | ClarifyVerdictResponse
  | RejectedVerdictResponse;
