import type { EntryUpdateRequest } from "./entry-update-request";

export interface UpdateEntryArgs {
  id: string;
  changes: EntryUpdateRequest;
}
