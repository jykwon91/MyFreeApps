import { TEXT_SIGNUP_NEEDED_NOTE } from "@mybookkeeper/api-client/constants/rentReminderLabels";

export interface RentReminderTextSignupNoteProps {
  signupUrl: string;
}

/** The tenant's number hasn't agreed to texts, so none will go out: where to send them to sign up. */
export default function RentReminderTextSignupNote({ signupUrl }: RentReminderTextSignupNoteProps) {
  return (
    <p className="text-xs text-muted-foreground" data-testid="rent-reminder-text-signup-note">
      {TEXT_SIGNUP_NEEDED_NOTE}{" "}
      <a
        href={signupUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="text-primary underline break-all"
      >
        {signupUrl}
      </a>
    </p>
  );
}
