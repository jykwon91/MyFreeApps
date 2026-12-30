import { getSourceInitial } from "@mybookkeeper/api-client/constants/calendarSources";
import { useCalendarSourceColors } from "@/shared/hooks/useCalendarSourceColors";

export interface CalendarSourceChipProps {
  source: string;
  /** What a bar or pill says when it has room: the source's name, or a tenant's. */
  text: string;
  className?: string;
}

/**
 * The text on a bar or pill, on a chip of its own fill so a hatched one never puts stripes behind it.
 *
 * Below 40px of room (a one-night bar has 24px) not even the start of the name fits, leaving colour as
 * the only cue; from 40px a cut name ("Furnish…") still says which source it is. Below it the chip
 * shows the source's initial, drawn in the same label colour, so the
 * 4.5:1 contrast the palette is held to still applies. The room is the bar's own width, asked of the
 * browser with a container query, because a month pill's width is a seventh of whatever the row is.
 * The bar's `title` and `aria-label` keep the full words; this is decoration for the eye.
 */
export default function CalendarSourceChip({ source, text, className = "" }: CalendarSourceChipProps) {
  const { colorOf } = useCalendarSourceColors();
  const style = { backgroundColor: colorOf(source) };
  return (
    <>
      <span className={`@min-[40px]:hidden rounded-sm px-0.5 font-bold ${className}`} style={style} data-testid="calendar-source-initial" data-source={source} aria-hidden="true">
        {getSourceInitial(source)}
      </span>
      <span className={`hidden @min-[40px]:block truncate rounded-sm ${className}`} style={style} data-testid="calendar-source-text" data-source={source}>
        {text}
      </span>
    </>
  );
}
