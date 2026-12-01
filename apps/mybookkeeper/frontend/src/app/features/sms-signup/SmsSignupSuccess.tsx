import type { SmsSignupOutcome } from "@/shared/types/sms/sms-signup-outcome";

export interface SmsSignupSuccessProps {
  outcome: SmsSignupOutcome;
}

export default function SmsSignupSuccess({ outcome }: SmsSignupSuccessProps) {
  return (
    <div role="status" className="text-center space-y-3" data-testid="sms-signup-success">
      <h2 className="text-xl font-semibold">Thanks, we saved your answer</h2>
      {outcome.consented ? (
        <p className="text-sm text-muted-foreground">
          You agreed to receive text messages from MyBookkeeper. Reply STOP to any text to opt out,
          or HELP for help.
        </p>
      ) : (
        <p className="text-sm text-muted-foreground">
          You didn't agree to text messages. That's fine: it doesn't affect renting.
        </p>
      )}
    </div>
  );
}
