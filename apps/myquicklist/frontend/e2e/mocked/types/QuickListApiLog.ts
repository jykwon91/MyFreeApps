import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { SentRequest } from "@platform/ui/test-support/types/SentRequest";

export interface QuickListApiLog {
  /** Every write the page sent, in order. */
  writes: SentRequest[];
  /** The stub's notes as they stand now. */
  entries: () => Entry[];
  /** How many GET /entries the page made. */
  entryReads: () => number;
}
