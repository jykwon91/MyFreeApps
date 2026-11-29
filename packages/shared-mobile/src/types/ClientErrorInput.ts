import type { ClientErrorDetails } from "./ClientErrorDetails";
import type { ClientErrorKind } from "./ClientErrorKind";

/** One error as the reporter received it, before it's made into a report. */
export interface ClientErrorInput extends Partial<ClientErrorDetails> {
  kind: ClientErrorKind;
}
