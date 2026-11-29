import type { ClientErrorKind } from "@platform/core/types/clientError/client-error-kind";
import type { ClientErrorTags } from "@platform/core/types/clientError/client-error-tags";

/** One error the website caught, before it's made into a report. */
export interface FrontendErrorInput {
  /** A page can't report a crash that killed it: `fatal` is the phone's. */
  kind: Exclude<ClientErrorKind, "fatal">;
  /** What failed, in a sentence. Put in front of the error's own description. */
  description?: string;
  /** The thrown value. Its description and stack go with the report. */
  error?: unknown;
  /** Used when there's no error, as the browser's own message for an uncaught one. */
  message?: string;
  tags?: ClientErrorTags;
}
