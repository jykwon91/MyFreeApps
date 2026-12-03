import { TEXT_SIGNUP_NEEDED_NOTE } from "@mybookkeeper/api-client/constants/rentReminderLabels";

/** The tenant hasn't agreed to texts, so none will go out. */
export default function RentReminderTextSignupNote() {
  return (
    <p className="text-xs text-muted-foreground" data-testid="rent-reminder-text-signup-note">
      {TEXT_SIGNUP_NEEDED_NOTE}
    </p>
  );
}
