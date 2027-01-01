import { rateLimitedMessage } from "@myjobhunter/api-client/utils/rateLimitedMessage";
import { PHONE_DRAFT_MESSAGES } from "../constants/outreachDraft";
import { PHONE_PEOPLE_MESSAGES } from "../constants/people";
import { writeFailure } from "./writeFailure";

/** What to say when a draft couldn't be written: the daily limit in the server's words, a gone person, or that it failed. Null when a cache reset called it off. */
export function draftFailure(error: unknown): string | null {
  return rateLimitedMessage(error, "outreachDraft") ?? writeFailure(error, PHONE_DRAFT_MESSAGES.couldntDraft, PHONE_PEOPLE_MESSAGES.gonePerson);
}
