import { LoadingButton } from "@platform/ui";
import type { ResendStatus } from "@platform/ui";
import { RESEND_STATUS } from "@/constants/resendStatus";

interface ResendVerificationActionProps {
  status: ResendStatus;
  onResend: () => void;
}

export default function ResendVerificationAction({ status, onResend }: ResendVerificationActionProps) {
  if (status === RESEND_STATUS.SENT) {
    return <p className="text-emerald-700">Verification email sent. Check your inbox.</p>;
  }
  if (status === RESEND_STATUS.ERROR) {
    return <p className="text-destructive">Couldn't resend right now. Try again shortly.</p>;
  }
  return (
    <LoadingButton
      type="button"
      isLoading={status === RESEND_STATUS.SENDING}
      loadingText="Sending..."
      className="w-full"
      onClick={onResend}
    >
      Resend verification email
    </LoadingButton>
  );
}
