import { LoadingButton } from "@platform/ui";
import type { ResendStatus } from "@platform/ui";

interface ResendVerificationActionProps {
  status: ResendStatus;
  onResend: () => void;
}

export default function ResendVerificationAction({ status, onResend }: ResendVerificationActionProps) {
  if (status === "sent") {
    return <p className="text-emerald-700">Verification email sent. Check your inbox.</p>;
  }
  if (status === "error") {
    return <p className="text-destructive">Couldn't resend right now. Try again shortly.</p>;
  }
  return (
    <LoadingButton
      type="button"
      isLoading={status === "sending"}
      loadingText="Sending..."
      className="w-full"
      onClick={onResend}
    >
      Resend verification email
    </LoadingButton>
  );
}
