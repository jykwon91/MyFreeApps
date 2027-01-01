import { CALENDAR_VIEW_MODE } from "@mybookkeeper/api-client/constants/calendarViewMode";
import type { CalendarView } from "@/shared/types/calendar/calendar-view";

/**
 * Fixed grid sizing for the unified calendar grid.
 *
 * Listings render as horizontal rows, days render as vertical columns.
 * Day cells are 44px wide on desktop (matches the project's 44x44 touch
 * target rule for tap behaviour on tablet). Listing label column is
 * wider so the listing name + property name fit without truncation.
 */
export const CALENDAR_DAY_CELL_PX = 44;
export const CALENDAR_ROW_HEIGHT_PX = 56;
export const CALENDAR_LABEL_COLUMN_PX = 200;

/**
 * Default visible window (days) — keep small enough that ~10 listings
 * fit on a 1280px wide viewport without horizontal scroll.
 *
 * Computed: 1280 - 200 (label) ≈ 1080 / 44 = 24.5 days. Round down to 30
 * and accept a small horizontal scroll on smaller desktops; the user
 * can step the window forward/back via prev/next buttons.
 */
export const CALENDAR_DEFAULT_WINDOW_DAYS = 30;

/**
 * Hard cap matches the backend (`MAX_WINDOW_DAYS`).
 */
export const CALENDAR_MAX_WINDOW_DAYS = 365;

/**
 * Window-size presets surfaced in the nav. Lets the host zoom out for
 * planning ("Year") or zoom in for inspection ("Month") without
 * clicking prev/next repeatedly.
 *
 * `days` is the visible window width; the active preset is highlighted.
 * Order matches reading order (narrow → wide).
 */
export const CALENDAR_WINDOW_PRESETS: ReadonlyArray<{ label: string; days: number }> = [
  { label: "Month", days: 30 },
  { label: "3 mo", days: 90 },
  { label: "6 mo", days: 180 },
  { label: "Year", days: 365 },
];

/**
 * Month-view geometry.
 *
 * The month grid is fluid — columns are sevenths of the available width, not
 * fixed pixels — so only the vertical rhythm is pinned here. The row count is
 * fixed at 6 so the page doesn't jump by a whole row between a 4-week-ish
 * February and a 6-row March, and so the skeleton can mirror the loaded
 * layout exactly.
 */
export const CALENDAR_WEEK_LENGTH = 7;
export const CALENDAR_MONTH_WEEKS = 6;
/** Event rows drawn per week before a day falls back to "+N more". */
export const CALENDAR_MONTH_MAX_LANES = 4;
export const CALENDAR_MONTH_LANE_HEIGHT_PX = 20;
export const CALENDAR_MONTH_LANE_GAP_PX = 2;
/** Space reserved at the top of a cell for the day number. */
export const CALENDAR_MONTH_DAY_HEADER_PX = 24;
/** Floor on week-row height so a quiet week still reads as a week. */
export const CALENDAR_MONTH_MIN_ROW_PX = 104;

/**
 * The two calendar shapes, in toggle order. `month` is the default — it is
 * the shape people already read fluently — and `timeline` stays available
 * for the per-listing question the month grid can't answer.
 */
export const CALENDAR_VIEW_OPTIONS: ReadonlyArray<{ value: CalendarView; label: string }> = [
  { value: CALENDAR_VIEW_MODE.MONTH, label: "Month" },
  { value: CALENDAR_VIEW_MODE.TIMELINE, label: "Timeline" },
];

export const CALENDAR_DEFAULT_VIEW: CalendarView = CALENDAR_VIEW_MODE.MONTH;

export function parseCalendarView(raw: string | null): CalendarView {
  return CALENDAR_VIEW_OPTIONS.some((o) => o.value === raw)
    ? (raw as CalendarView)
    : CALENDAR_DEFAULT_VIEW;
}

/** Column headings, Sunday-first to match `Date#getUTCDay`. */
export const CALENDAR_WEEKDAY_LABELS: readonly string[] = [
  "Sun",
  "Mon",
  "Tue",
  "Wed",
  "Thu",
  "Fri",
  "Sat",
];

/**
 * Labels for a lease the host hasn't linked to a listing yet, when it's a
 * property that's missing. See `CALENDAR_UNASSIGNED_LISTING_LABEL`.
 */
export const CALENDAR_UNASSIGNED_PROPERTY_LABEL = "Not linked to a property";

/**
 * Map key standing in for a null listing/property id when grouping. Real ids
 * are UUIDs, so this can never collide with one.
 */
export const CALENDAR_UNASSIGNED_KEY = "unassigned";
