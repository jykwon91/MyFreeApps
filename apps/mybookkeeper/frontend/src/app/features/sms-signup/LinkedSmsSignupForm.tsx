import SmsSignupForm from "./SmsSignupForm";
import SmsSignupSuccess from "./SmsSignupSuccess";
import { useLinkedSmsSignupForm } from "./useLinkedSmsSignupForm";

export interface LinkedSmsSignupFormProps {
  token: string;
}

/** The form on a tenant's own link, once the link is known to work. */
export default function LinkedSmsSignupForm({ token }: LinkedSmsSignupFormProps) {
  const controller = useLinkedSmsSignupForm(token);
  return controller.outcome ? (
    <SmsSignupSuccess outcome={controller.outcome} />
  ) : (
    <SmsSignupForm controller={controller} />
  );
}
