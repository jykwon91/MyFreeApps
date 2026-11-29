import type { ClientErrorTags } from "@platform/core/types/clientError/client-error-tags";

/** What a handled failure tells `reportClientError`. */
export interface ClientErrorDetails {
  /** What failed, in a sentence: "Couldn't store the new session". Also what goes to the device log. */
  description: string;
  /** The thrown value, when there is one. Its message and stack go with the report. */
  error?: unknown;
  /** A machine code to find every report of this failure by, such as Turnstile's "300030". */
  code?: string;
  tags?: ClientErrorTags;
}
