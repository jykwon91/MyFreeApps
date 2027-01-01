import { PERSON_MESSAGES } from "../constants/personMessages";
import { personChangedCurrent } from "./personChangedCurrent";

/** What to say when a change was refused because the person changed elsewhere first; otherwise null. */
export function personChangedMessage(error: unknown): string | null {
  return personChangedCurrent(error) === null ? null : PERSON_MESSAGES.changedElsewhere;
}
