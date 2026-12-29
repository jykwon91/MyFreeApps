import { CALENDAR_HATCH } from "@mybookkeeper/api-client/constants/calendarHatch";
import { isHatchedSource } from "@mybookkeeper/api-client/utils/isHatchedSource";

const { angleDegrees, stripePx, stripeOpacity } = CALENDAR_HATCH;
const STRIPE = `rgba(255,255,255,${stripeOpacity})`;
const HATCH_GRADIENT = `repeating-linear-gradient(${angleDegrees}deg, transparent, transparent ${stripePx}px, ${STRIPE} ${stripePx}px, ${STRIPE} ${stripePx * 2}px)`;

/** The CSS background-image that hatches a source drawn without colour alone, or undefined for the rest. */
export function hatchBackgroundImage(source: string): string | undefined {
  return isHatchedSource(source) ? HATCH_GRADIENT : undefined;
}
