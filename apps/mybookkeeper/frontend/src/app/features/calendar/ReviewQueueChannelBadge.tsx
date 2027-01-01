import { Home, Mail, Building2, Globe } from "lucide-react";
import { useCalendarSourceColors } from "@/shared/hooks/useCalendarSourceColors";

const CHANNEL_META: Record<
  string,
  { label: string; Icon: typeof Home }
> = {
  airbnb: {
    label: "Airbnb",
    Icon: Home,
  },
  furnished_finder: {
    label: "Furnished Finder",
    Icon: Mail,
  },
  booking_com: {
    label: "Booking.com",
    Icon: Building2,
  },
  vrbo: {
    label: "Vrbo",
    Icon: Globe,
  },
};

const FALLBACK_META = {
  label: "Unknown",
  Icon: Globe,
};

export interface ReviewQueueChannelBadgeProps {
  channel: string;
}

/**
 * Pill showing the booking channel (Airbnb, Furnished Finder, etc.) in the same
 * colour the calendar draws that channel with, so a channel looks the same here and on its bar.
 * Distinct from SourceBadge (which is for inquiry sources) — the channel slug
 * format differs between the two domains.
 */
export default function ReviewQueueChannelBadge({ channel }: ReviewQueueChannelBadgeProps) {
  const meta = CHANNEL_META[channel] ?? FALLBACK_META;
  const { Icon, label } = meta;
  const { colorOf, label: labelColor } = useCalendarSourceColors();

  return (
    <span
      className="inline-flex shrink-0 items-center gap-1 px-2 py-0.5 rounded text-xs font-medium"
      style={{ backgroundColor: colorOf(channel), color: labelColor }}
      data-testid={`channel-badge-${channel}`}
      aria-label={`Channel: ${label}`}
    >
      <Icon className="h-3 w-3" aria-hidden="true" />
      {label}
    </span>
  );
}
