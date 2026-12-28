import type { Entry } from "./entry";

/** One write in flight on one note (store/savesInFlight). */
export interface SaveHandle {
  entryId: string;
  /** Order the writes started in, across every note. */
  seq: number;
  /** The note fields this write sets (fieldsTouchedBy). */
  fields: ReadonlySet<keyof Entry>;
}
