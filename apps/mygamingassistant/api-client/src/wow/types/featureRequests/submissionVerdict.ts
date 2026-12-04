import type { SUBMISSION_VERDICTS } from "../../data/featureRequests/featureRequestEnums";

/** What the refiner decided about one submission. */
export type SubmissionVerdict = (typeof SUBMISSION_VERDICTS)[number];
