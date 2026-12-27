import { personChangedMessage } from "@myjobhunter/api-client/utils/personChangedMessage";
import { PHONE_PEOPLE_MESSAGES } from "../constants/people";
import { writeFailure } from "./writeFailure";

/** writeFailure for a change to a person: that it was refused because they changed elsewhere first, that they're gone, or else why. */
export function personWriteFailure(error: unknown, failed: string): string | null {
  return personChangedMessage(error) ?? writeFailure(error, failed, PHONE_PEOPLE_MESSAGES.gonePerson);
}
