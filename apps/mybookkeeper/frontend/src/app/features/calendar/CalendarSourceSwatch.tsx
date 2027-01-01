import { isHatchedSource } from "@mybookkeeper/api-client/utils/isHatchedSource";
import { useCalendarSourceColors } from "@/shared/hooks/useCalendarSourceColors";
import { hatchBackgroundImage } from "./calendar-hatch";

export interface CalendarSourceSwatchProps {
  source: string;
  /** Round for a dot beside a row; square for a legend or filter key. */
  shape?: "square" | "round";
  className?: string;
}

/**
 * A source's color with its hatch, for a source that has one, so it reads without color.
 * Decoration only: everywhere one appears the source is also named in words.
 */
export default function CalendarSourceSwatch({ source, shape = "square", className = "" }: CalendarSourceSwatchProps) {
  const { colorOf, label } = useCalendarSourceColors();
  return (
    <span
      className={`inline-block h-3 w-3 shrink-0 ${shape === "round" ? "rounded-full" : "rounded-sm"} ${className}`}
      style={{
        backgroundColor: colorOf(source),
        backgroundImage: hatchBackgroundImage(source, label),
      }}
      data-testid="calendar-source-swatch"
      data-source={source}
      data-hatched={isHatchedSource(source)}
      aria-hidden="true"
    />
  );
}
