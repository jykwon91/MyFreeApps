import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";
import { isHatchedSource } from "@mybookkeeper/api-client/utils/isHatchedSource";

const { angleDegrees, stripePx, stripeOpacity } = CALENDAR_HATCH;

/** The CSS background-image that hatches a source drawn without colour alone, or undefined for the rest. `stripeColor` is the theme's label colour. */
export function hatchBackgroundImage(source: string, stripeColor: string): string | undefined {
  if (!isHatchedSource(source)) return undefined;
  const stripe = `color-mix(in srgb, ${stripeColor} ${stripeOpacity * 100}%, transparent)`;
  return `repeating-linear-gradient(${angleDegrees}deg, transparent, transparent ${stripePx}px, ${stripe} ${stripePx}px, ${stripe} ${stripePx * 2}px)`;
}
