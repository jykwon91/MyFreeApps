import type { Entry } from "@myquicklist/api-client/types/entry/entry";
import type { Gate } from "@platform/ui/test-support/types/Gate";
import type { SortOutcome } from "./SortOutcome";

export interface QuickListApiOptions {
  /** Notes already saved, newest first or not (the stub orders them). */
  entries?: Entry[];
  /** What the categorizer does with each new or re-sorted note; null leaves it pending. */
  sort?: (text: string) => SortOutcome | null;
  /** Answer this many POST /entries with a 500 before saving any. */
  failCaptures?: number;
  /** Answer this many PATCH /entries/{id} with a 500 before applying any. */
  failUpdates?: number;
  /** Answer this many GET /lists with a 500 first. */
  failListReads?: number;
  /** Hold every POST /entries until released. */
  holdCaptures?: Gate;
  /** Hold every GET /lists until released. */
  holdListReads?: Gate;
}
