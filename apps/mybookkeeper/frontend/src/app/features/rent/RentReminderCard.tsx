import { useState } from "react";
import { Button } from "@platform/ui";
import LoadErrorAlert from "@/shared/components/ui/LoadErrorAlert";
import { useCanWrite } from "@/shared/hooks/useOrgRole";
import { useGetRentReminderOverviewQuery } from "@mybookkeeper/api-client/store/rentRemindersApi";
import { needsTextSignup } from "@mybookkeeper/api-client/utils/needsTextSignup";
import { describePlan } from "@mybookkeeper/api-client/utils/rentReminderFormat";
import RentReminderForm from "./RentReminderForm";
import RentReminderHistory from "./RentReminderHistory";
import RentReminderPreviewBox from "./RentReminderPreviewBox";
import RentReminderSkeleton from "./RentReminderSkeleton";
import RentReminderTextSignupLink from "./RentReminderTextSignupLink";
import RentReminderTextSignupNote from "./RentReminderTextSignupNote";

export interface RentReminderCardProps {
  applicantId: string;
}

/**
 * Rent reminders for one tenant: a heads-up before rent is due, by email
 * and/or a text from the host's Twilio number.
 *
 * Reminders only — nothing here knows whether rent was paid. The amount quoted
 * comes from the rent schedule above (split across pay days for a weekly
 * payer), so the card is only meaningful once a schedule exists.
 */
export default function RentReminderCard({ applicantId }: RentReminderCardProps) {
  const canWrite = useCanWrite();
  const [editing, setEditing] = useState(false);
  const { data: overview, isLoading, isError, isFetching, refetch } =
    useGetRentReminderOverviewQuery(applicantId);

  if (isLoading) return <RentReminderSkeleton />;

  if (isError || !overview) {
    return (
      <LoadErrorAlert message="Couldn't load rent reminders." isRetrying={isFetching} onRetry={() => void refetch()} />
    );
  }

  const { plan } = overview;

  if (editing) {
    return (
      <RentReminderForm
        applicantId={applicantId}
        overview={overview}
        onSaved={() => setEditing(false)}
        onCancel={() => setEditing(false)}
      />
    );
  }

  if (!plan) {
    return (
      <div className="space-y-3" data-testid="rent-reminder-empty">
        <p className="text-sm text-muted-foreground">
          Send this tenant a friendly heads-up before rent is due — by email or
          by text.
        </p>
        {canWrite ? (
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => setEditing(true)}
            className="min-h-[44px]"
            data-testid="rent-reminder-setup"
          >
            Set up reminders
          </Button>
        ) : null}
      </div>
    );
  }

  return (
    <div className="space-y-4" data-testid="rent-reminder-card">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm" data-testid="rent-reminder-summary">
          {describePlan(plan)}
        </p>
        {canWrite ? (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setEditing(true)}
            className="min-h-[44px] shrink-0"
            data-testid="rent-reminder-edit"
          >
            Edit
          </Button>
        ) : null}
      </div>

      {plan.sms_enabled && overview.sms.available && overview.sms.allowed ? (
        <RentReminderTextSignupLink
          applicantId={applicantId}
          status={overview.text_signup}
          canWrite={canWrite}
        />
      ) : null}
      {plan.sms_enabled && needsTextSignup(overview) ? (
        <RentReminderTextSignupNote signupUrl={overview.sms.signup_url} />
      ) : null}

      <RentReminderPreviewBox applicantId={applicantId} plan={plan} canWrite={canWrite} />

      <div className="space-y-1">
        <h3 className="text-sm font-medium">History</h3>
        <RentReminderHistory applicantId={applicantId} />
      </div>
    </div>
  );
}
