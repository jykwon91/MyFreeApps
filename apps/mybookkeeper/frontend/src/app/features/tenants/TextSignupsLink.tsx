import { Link } from "react-router-dom";
import { useGetSmsConsentAccessQuery } from "@mybookkeeper/api-client/store/smsConsentsApi";

/** Only for the account that sends MyBookkeeper's texts; nothing for anyone else, or while it's being checked. */
export default function TextSignupsLink() {
  const { data } = useGetSmsConsentAccessQuery();
  if (!data?.can_view) return null;

  return (
    <Link
      to="/sms-consents"
      className="inline-flex min-h-[44px] items-center rounded-md border px-3 text-sm font-medium hover:bg-muted"
      data-testid="tenants-text-signups-link"
    >
      Text sign-ups
    </Link>
  );
}
