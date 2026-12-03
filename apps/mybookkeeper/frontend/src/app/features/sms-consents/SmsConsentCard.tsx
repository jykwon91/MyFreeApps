import type { SmsConsent } from "@mybookkeeper/api-client/types/sms/sms-consent";
import Badge from "@/shared/components/ui/Badge";
import { formatDateTime } from "@/shared/utils/date";
import { smsConsentDisplay } from "./smsConsentDisplay";

export interface SmsConsentCardProps {
  consent: SmsConsent;
}

export default function SmsConsentCard({ consent }: SmsConsentCardProps) {
  const display = smsConsentDisplay(consent);
  return (
    <li
      className="rounded-lg border bg-card p-4"
      data-testid="sms-consent-card"
      data-source={consent.source}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium truncate">{display.title}</p>
          <p className="text-sm text-muted-foreground">{display.subtitle}</p>
        </div>
        <Badge label={display.badgeLabel} color={display.badgeColor} />
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        {formatDateTime(consent.created_at)} · {display.origin}
      </p>
    </li>
  );
}
