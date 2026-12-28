import { CAPTURE_COPY, LISTS_COPY } from "@myquicklist/api-client/constants/copy";

/** Why "Just captured" has nothing to show: the lists (the chips need them) or the notes didn't load. Null when neither failed. */
export function recentLoadFailedMessage(listsFailed: boolean, notesFailed: boolean): string | null {
  if (listsFailed) return LISTS_COPY.loadFailed;
  if (notesFailed) return CAPTURE_COPY.recentLoadFailed;
  return null;
}
