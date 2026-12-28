import type { ConsumeTag } from "./consume-tag";

/** Body of PATCH /entries/{id}: only the fields sent change. */
export interface EntryUpdateRequest {
  text?: string;
  list_id?: string;
  done?: boolean;
  /** null clears the tag; ignored for a note that isn't on a watch-and-listen list. */
  consume_tag?: ConsumeTag | null;
}
