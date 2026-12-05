import { useId, useState } from "react";
import { AlertBox, extractErrorMessage, LoadingButton, LoadingRegion, showError, showSuccess, Skeleton } from "@platform/ui";
import {
  useGetRentReminderPreviewQuery,
  useSendRentReminderNowMutation,
} from "@mybookkeeper/api-client/store/rentRemindersApi";
import { formatCurrency } from "@/shared/utils/currency";
import { formatDueDate, formatSendMoment } from "@mybookkeeper/api-client/utils/rentReminderFormat";
import { mayHaveBeenSentRefusalMessage } from "@mybookkeeper/api-client/utils/mayHaveBeenSentRefusalMessage";
import { rentReminderChannelWords } from "@mybookkeeper/api-client/utils/rentReminderChannelWords";
import { rentReminderPlanChannels } from "@mybookkeeper/api-client/utils/rentReminderPlanChannels";
import { RENT_REMINDER_BOTH_ADDRESSES_NOTE } from "@mybookkeeper/api-client/constants/rentReminderLabels";
import { RENT_REMINDER_SMS_OPT_OUT_NOTE } from "@mybookkeeper/api-client/constants/rentReminderSmsOptOut";
import type { RentReminderPlan } from "@mybookkeeper/api-client/types/rent/rent-reminder-plan";
import type { RentReminderPreview } from "@mybookkeeper/api-client/types/rent/rent-reminder-preview";
import type { RentReminderSend } from "@mybookkeeper/api-client/types/rent/rent-reminder-send";
import RentReminderPossiblySentWarning from "./RentReminderPossiblySentWarning";
import { possiblySentKey } from "./rent-reminder-possibly-sent";
import { sendNowToast } from "./rent-reminder-send-now-toast";

export interface RentReminderPreviewBoxProps {
  applicantId: string;
  plan: RentReminderPlan;
  canWrite: boolean;
}

function reportResults(results: RentReminderSend[]) {
  const toast = sendNowToast(results);
  if (toast.isProblem) {
    showError(toast.message);
    return;
  }
  showSuccess(toast.message);
}

/**
 * The next reminder exactly as the tenant will read it, when it goes out, and
 * one Send-now button that sends every enabled channel together — email and
 * text never go out at different times.
 */
export default function RentReminderPreviewBox({
  applicantId,
  plan,
  canWrite,
}: RentReminderPreviewBoxProps) {
  const { data: preview, isLoading, isError } = useGetRentReminderPreviewQuery(applicantId);
  const [sendNow, { isLoading: isSending }] = useSendRentReminderNowMutation();
  // The confirmation holds only for the reminder and tries it was given for:
  // a new due date or a newer try clears it.
  const [confirmedFor, setConfirmedFor] = useState<string | null>(null);
  const warningId = useId();

  async function handleSend(shown: RentReminderPreview) {
    const confirmed = confirmedFor === possiblySentKey(shown) ? shown.possibly_sent : [];
    setConfirmedFor(null);
    try {
      reportResults(
        await sendNow({
          applicantId,
          due_date: shown.due_date,
          amount: shown.amount,
          message: shown.send_now_message,
          channels: rentReminderPlanChannels(plan),
          confirmed_possibly_sent: confirmed,
        }).unwrap(),
      );
    } catch (error) {
      showError(mayHaveBeenSentRefusalMessage(error) || extractErrorMessage(error));
    }
  }

  if (isLoading) {
    return (
      <LoadingRegion label="Loading rent reminder preview…" className="rounded-lg border p-4 space-y-3 bg-card">
        <Skeleton className="h-3 w-48" />
        <Skeleton className="h-12 w-full" />
        <Skeleton className="h-9 w-32" />
      </LoadingRegion>
    );
  }

  if (isError) {
    return <AlertBox variant="error" role="alert">Couldn&apos;t load the next reminder.</AlertBox>;
  }

  if (!preview) {
    return (
      <p className="text-sm text-muted-foreground" data-testid="rent-reminder-preview-none">
        No upcoming rent to remind about. Set up or extend the rent schedule above.
      </p>
    );
  }

  const channels = rentReminderPlanChannels(plan);
  const alreadySent = preview.sent_channels.length > 0;
  const possiblySent = !alreadySent && preview.possibly_sent.length > 0;
  const confirmedResend = confirmedFor === possiblySentKey(preview);

  return (
    <div className="rounded-lg border p-4 space-y-3 bg-card" data-testid="rent-reminder-preview">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-xs uppercase tracking-wide text-muted-foreground">
          Next: {formatCurrency(preview.amount)} due {formatDueDate(preview.due_date)}
        </p>
        <p className="text-xs text-muted-foreground" data-testid="rent-reminder-send-at">
          {plan.is_active
            ? `Sends ${formatSendMoment(preview.send_at, plan.timezone)}`
            : "Reminders are paused"}
        </p>
      </div>

      <blockquote
        className="text-sm border-l-2 pl-3 whitespace-pre-wrap break-words"
        data-testid="rent-reminder-message"
      >
        {preview.message}
      </blockquote>

      {preview.email_to_both_addresses ? (
        <p className="text-xs text-muted-foreground" data-testid="rent-reminder-both-addresses-note">
          {RENT_REMINDER_BOTH_ADDRESSES_NOTE}
        </p>
      ) : null}

      {plan.sms_enabled ? (
        <p className="text-xs text-muted-foreground" data-testid="rent-reminder-sms-opt-out-note">
          {RENT_REMINDER_SMS_OPT_OUT_NOTE}
        </p>
      ) : null}

      {canWrite && !alreadySent && preview.send_now_message !== preview.message ? (
        <p className="text-xs text-muted-foreground" data-testid="rent-reminder-send-now-message">
          If you send it now, it will read: {preview.send_now_message}
        </p>
      ) : null}

      {canWrite && channels.length > 0 && possiblySent ? (
        <RentReminderPossiblySentWarning
          id={warningId}
          sends={preview.possibly_sent}
          confirmed={confirmedResend}
          onConfirmedChange={(checked) => setConfirmedFor(checked ? possiblySentKey(preview) : null)}
        />
      ) : null}

      {canWrite && channels.length > 0 ? (
        <LoadingButton
          type="button"
          variant="secondary"
          size="sm"
          isLoading={isSending}
          loadingText="Sending..."
          disabled={isSending || alreadySent || (possiblySent && !confirmedResend)}
          aria-describedby={canWrite && possiblySent ? warningId : undefined}
          onClick={() => void handleSend(preview)}
          className="min-h-[44px] w-full sm:w-auto"
          data-testid="rent-reminder-send-now"
        >
          {alreadySent ? "Sent for this due date" : `Send ${rentReminderChannelWords(channels)} now`}
        </LoadingButton>
      ) : null}
    </div>
  );
}
