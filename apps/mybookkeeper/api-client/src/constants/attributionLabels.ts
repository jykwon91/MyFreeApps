import type { Transaction } from "../types/transaction/transaction";

const PAYOUT_LABELS: Readonly<Record<string, string>> = {
  airbnb: "Airbnb payout",
  vrbo: "VRBO payout",
  "booking.com": "Booking.com payout",
};

export function attributionPayoutLabel(channel: string): string {
  return PAYOUT_LABELS[channel] ?? `${channel} payout`;
}

/** Why a payment from a tenant whose lease ran out still asks the host, instead of matching on its own. */
export const UNNAMED_TENANT_NAME = "this tenant";

export function lapsedTenancyLine(tenantName: string, endedOn: string): string {
  const subject = tenantName.charAt(0).toUpperCase() + tenantName.slice(1);
  return `${subject}'s lease ended ${endedOn} and the tenancy is still open: confirm, or record a renewal or end the tenancy to stop these.`;
}

type AttributionSource = NonNullable<Transaction["attribution_source"]>;

const SOURCE_LABELS: Readonly<Record<AttributionSource, string>> = {
  auto_exact: "auto — exact match",
  auto_fuzzy_confirmed: "auto — fuzzy confirmed",
  auto_alias: "auto — remembered payer",
  manual: "manual",
};

export function attributionSourceLabel(source: AttributionSource): string {
  return SOURCE_LABELS[source];
}
