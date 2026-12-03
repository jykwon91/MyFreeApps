import { TEXT_SIGNUP_NEEDED_NOTE } from "../constants/rentReminderLabels";

/** The sign-up note as one line of plain text, for screens that can't show a link. */
export function textSignupNote(signupUrl: string): string {
  return `${TEXT_SIGNUP_NEEDED_NOTE} ${signupUrl}`;
}
