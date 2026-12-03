import { useParams } from "react-router-dom";
import { httpStatus } from "@platform/core/utils/httpStatus";
import LoadErrorAlert from "@/shared/components/ui/LoadErrorAlert";
import { useCheckSmsSignupLinkQuery } from "@mybookkeeper/api-client/store/smsConsentsApi";
import LinkedSmsSignupForm from "@/app/features/sms-signup/LinkedSmsSignupForm";
import SmsSignupFormSkeleton from "@/app/features/sms-signup/SmsSignupFormSkeleton";
import SmsSignupLinkInvalid from "@/app/features/sms-signup/SmsSignupLinkInvalid";
import SmsSignupShell from "@/app/features/sms-signup/SmsSignupShell";
import { SMS_SIGNUP_MESSAGES } from "@/app/features/sms-signup/sms-signup-messages";

const NOT_FOUND = 404;

/** Public: a tenant's own sign-up link from their landlord. The number and the choice; the link says who. */
export default function SmsSignupLink() {
  const { token = "" } = useParams<{ token: string }>();
  const { isLoading, isFetching, isError, error, refetch } = useCheckSmsSignupLinkQuery(token, { skip: !token });

  let body;
  if (!token || (isError && httpStatus(error) === NOT_FOUND)) {
    body = <SmsSignupLinkInvalid />;
  } else if (isLoading) {
    body = <SmsSignupFormSkeleton />;
  } else if (isError) {
    body = (
      <LoadErrorAlert message={SMS_SIGNUP_MESSAGES.linkCheckFailed} isRetrying={isFetching} onRetry={() => void refetch()} />
    );
  } else {
    body = <LinkedSmsSignupForm token={token} />;
  }

  return <SmsSignupShell intro={SMS_SIGNUP_MESSAGES.linkIntro}>{body}</SmsSignupShell>;
}
