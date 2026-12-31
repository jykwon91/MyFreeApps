import { VISIT_NOTES_MAX_LENGTH } from "@myfoodlog/api-client/constants/limits";
import { cutText } from "@platform/core/utils/cutText";
import { noteText } from "./controlCharacters";

/** `addition` after `notes`, on a new line, cut to what a visit's notes hold. */
export function joinNotes(notes: string, addition: string): string {
  const added = noteText(addition);
  if (added === "") return notes;
  const joined = notes.trim() === "" ? added : `${notes.trimEnd()}\n${added}`;
  return cutText(joined, VISIT_NOTES_MAX_LENGTH) ?? "";
}
