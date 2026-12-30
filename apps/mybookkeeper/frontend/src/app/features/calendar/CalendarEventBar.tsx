import { formatCount } from "@/shared/utils/count";
import { getSourceLabel, isReadOnlySource } from "@mybookkeeper/api-client/constants/calendarSources";
import { hatchBackgroundImage } from "./calendar-hatch";
import { useCalendarSourceColors } from "@/shared/hooks/useCalendarSourceColors";
import { CALENDAR_DAY_CELL_PX } from "@/shared/lib/calendar-constants";
import type { CalendarEvent } from "@mybookkeeper/api-client/types/calendar/calendar-event";

export interface CalendarEventBarProps {
  event: CalendarEvent;
  startCol: number;
  span: number;
  onClick: (event: CalendarEvent) => void;
}

/**
 * Single colored bar for one blackout event.
 *
 * Positioned absolutely within the listing row's track. The native
 * `title` attribute serves as the tooltip.
 *
 * `manual` source gets a hatched overlay so it visually reads as
 * operator-entered (vs. an iCal import).
 *
 * Top-right corner shows tiny indicators when the host has added notes
 * (📝) or file attachments (📎). Clicking still opens the detail dialog.
 */
export default function CalendarEventBar({ event, startCol, span, onClick }: CalendarEventBarProps) {
  const { colorOf, label: labelColor } = useCalendarSourceColors();
  const color = colorOf(event.source);
  const label = getSourceLabel(event.source);
  // A channel bar can only say which channel it came from — iCal sends no
  // guest name. A tenancy knows exactly who lives there, and that name is
  // the reason the host is looking at the row at all.
  const isTenancy = isReadOnlySource(event.source);
  const barLabel = isTenancy ? (event.summary ?? label) : label;
  const kindWord = isTenancy ? "tenancy" : "blackout";

  const hasNotes = event.host_notes != null;
  const hasAttachments = event.attachment_count > 0;

  const tooltip = [
    label,
    `${event.starts_on} → ${event.ends_on}`,
    event.summary ? event.summary : null,
    hasNotes ? "Has notes" : null,
    hasAttachments ? `${event.attachment_count} attachment${event.attachment_count !== 1 ? "s" : ""}` : null,
  ]
    .filter(Boolean)
    .join("\n");

  return (
    <button
      type="button"
      onClick={() => onClick(event)}
      className="absolute top-1.5 bottom-1.5 rounded text-xs px-2 flex items-center overflow-hidden cursor-pointer shadow-sm hover:shadow-md hover:brightness-110 transition-all focus:outline-none focus:ring-2 focus:ring-offset-1 focus:ring-primary"
      style={{
        left: startCol * CALENDAR_DAY_CELL_PX + 2,
        width: Math.max(0, span * CALENDAR_DAY_CELL_PX - 4),
        backgroundColor: color,
        backgroundImage: hatchBackgroundImage(event.source, labelColor),
        color: labelColor,
      }}
      title={tooltip}
      aria-label={`${barLabel} ${kindWord} from ${event.starts_on} to ${event.ends_on}. Click for details.`}
      data-testid="calendar-event-bar"
      data-source={event.source}
      data-event-id={event.id}
    >
      {/* The label sits on a chip of the bar's own fill, so a hatched bar never puts stripes behind text. */}
      <span className="truncate rounded-sm px-1" style={{ backgroundColor: color }}>{barLabel}</span>

      {/* Notes / attachment indicators — top-right of the bar */}
      {(hasNotes || hasAttachments) ? (
        <span
          className="absolute top-0.5 right-1 flex gap-0.5 text-[10px] leading-none opacity-90"
          aria-hidden="true"
          data-testid="event-bar-indicators"
        >
          {hasNotes ? <span title="Has notes">📝</span> : null}
          {hasAttachments ? <span title={formatCount(event.attachment_count, "attachment")}>📎</span> : null}
        </span>
      ) : null}
    </button>
  );
}
