import type { EntryCreateRequest } from "@myquicklist/api-client/types/entry/entry-create-request";

/** The capture a Save made for the words in the box, kept until it's stored or confirmed sent. */
export interface PendingCapture {
  /** The words as saved (trimmed). */
  text: string;
  request: EntryCreateRequest;
}
