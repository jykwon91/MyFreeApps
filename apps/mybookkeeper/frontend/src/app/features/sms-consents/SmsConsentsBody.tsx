import { AlertBox, extractErrorMessage } from "@platform/ui";
import { useGetSmsConsentsQuery } from "@mybookkeeper/api-client/store/smsConsentsApi";
import EmptyState from "@/shared/components/ui/EmptyState";
import LoadErrorAlert from "@/shared/components/ui/LoadErrorAlert";
import { hasHttpStatus } from "@/shared/utils/http-status";
import SmsConsentCard from "./SmsConsentCard";
import SmsConsentsSkeleton from "./SmsConsentsSkeleton";

const FORBIDDEN = 403;

export default function SmsConsentsBody() {
  const { data, error, isLoading, isFetching, refetch } = useGetSmsConsentsQuery();

  if (isLoading) return <SmsConsentsSkeleton />;

  if (error) {
    if (hasHttpStatus(error, FORBIDDEN)) {
      return (
        <AlertBox variant="info" data-testid="sms-consents-forbidden">
          {extractErrorMessage(error)}
        </AlertBox>
      );
    }
    return (
      <LoadErrorAlert
        message="We couldn't load text sign-ups."
        isRetrying={isFetching}
        onRetry={() => void refetch()}
      />
    );
  }

  if (!data || data.length === 0) {
    return <EmptyState message="No one has used the text sign-up page yet." />;
  }

  return (
    <ul className="space-y-3" data-testid="sms-consents-list">
      {data.map((consent) => (
        <SmsConsentCard key={consent.id} consent={consent} />
      ))}
    </ul>
  );
}
