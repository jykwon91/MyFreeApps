import type { BadgeColor } from "@/shared/components/ui/Badge";

/** What one text sign-up card shows, worked out from its record. */
export interface SmsConsentDisplay {
  title: string;
  subtitle: string;
  badgeLabel: string;
  badgeColor: BadgeColor;
  /** Where the answer came from, after its time. */
  origin: string;
}
