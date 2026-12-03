import { LoadingButton, StatusBadge } from "@platform/ui";
import {
  TEXT_SIGNUP_LINK_MESSAGES as MESSAGES,
  TEXT_SIGNUP_STATUS_LABELS,
} from "@mybookkeeper/api-client/constants/textSignupLink";
import type { TextSignupStatus } from "@mybookkeeper/api-client/types/sms/text-signup-status";
import { TEXT_SIGNUP_STATUS_TONE } from "./text-signup-status-tone";
import { useCopyTextSignupLink } from "./useCopyTextSignupLink";

export interface RentReminderTextSignupLinkProps {
  applicantId: string;
  status: TextSignupStatus;
  canWrite: boolean;
}

/** Whether the tenant agreed to texts, and their own sign-up link to send them. */
export default function RentReminderTextSignupLink({ applicantId, status, canWrite }: RentReminderTextSignupLinkProps) {
  const { copy, isLoading, uncopiedMessage } = useCopyTextSignupLink(applicantId);

  return (
    <div className="space-y-2" data-testid="rent-reminder-text-signup">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-medium">{MESSAGES.heading}</h3>
        <StatusBadge
          tone={TEXT_SIGNUP_STATUS_TONE[status]}
          label={TEXT_SIGNUP_STATUS_LABELS[status]}
          data-testid="rent-reminder-text-signup-status"
        />
      </div>
      {canWrite ? (
        <>
          <p className="text-xs text-muted-foreground">{MESSAGES.hint}</p>
          <LoadingButton
            type="button"
            variant="secondary"
            size="sm"
            isLoading={isLoading}
            loadingText={MESSAGES.copying}
            onClick={() => void copy()}
            className="min-h-[44px]"
            data-testid="rent-reminder-copy-signup-link"
          >
            {MESSAGES.copy}
          </LoadingButton>
        </>
      ) : null}
      {uncopiedMessage ? (
        <textarea
          readOnly
          value={uncopiedMessage}
          onFocus={(event) => event.currentTarget.select()}
          rows={4}
          aria-label={MESSAGES.copy}
          className="w-full rounded border bg-background px-2 py-1 text-sm"
          data-testid="rent-reminder-signup-message"
        />
      ) : null}
    </div>
  );
}
