import type { SmsConsent } from "@mybookkeeper/api-client/types/sms/sms-consent";
import Badge from "@/shared/components/ui/Badge";
import { formatDateTime } from "@/shared/utils/date";
import { formatUsMobile } from "@/shared/utils/us-mobile-number";

export interface SmsConsentCardProps {
  consent: SmsConsent;
}

export default function SmsConsentCard({ consent }: SmsConsentCardProps) {
  return (
    <li className="rounded-lg border bg-card p-4" data-testid="sms-consent-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium truncate">{consent.signup_name}</p>
          <p className="text-sm text-muted-foreground">{formatUsMobile(consent.signup_phone)}</p>
        </div>
        <Badge
          label={consent.consented ? "Agreed to texts" : "Did not agree"}
          color={consent.consented ? "green" : "gray"}
        />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {formatDateTime(consent.created_at)} · wording version {consent.consent_version}
      </p>
    </li>
  );
}
