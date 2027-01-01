import type { DecimalSeparator } from "@platform/core/types/text/decimal-separator";
import { formatTag } from "@platform/core/utils/tag";
import { format, parseISO } from "date-fns";
import { RENTAL_ROI_LOAN_LINE_LABELS } from "../constants/rentalRoiBreakdown";
import {
  RENTAL_ROI_DEFAULT_TARGET_PCT,
  RENTAL_ROI_MAX_TARGET_PCT,
  RENTAL_ROI_MIN_TARGET_PCT,
  RENTAL_ROI_THOUSANDS_DIGITS,
  RENTAL_ROI_TYPED_TARGET,
} from "../constants/rentalRoi";
import { RENTAL_ROI_FULL_WINDOW_MONTHS } from "../constants/rentalRoiWindow";
import type { RentalRoiHeadline } from "../types/analytics/rental-roi-headline";
import type { RentalRoiSummary } from "../types/analytics/rental-roi-summary";
import { formatMoneyCents } from "./mortgageFormat";

/**
 * The target return from a URL param or input: clamped to 0–100, and anything
 * that isn't a number (blank, "abc") falls back to the default.
 */
export function parseTargetReturnPct(raw: string | null): number {
  if (raw === null || raw.trim() === "") return RENTAL_ROI_DEFAULT_TARGET_PCT;
  const value = Number(raw);
  if (!Number.isFinite(value)) return RENTAL_ROI_DEFAULT_TARGET_PCT;
  return Math.min(RENTAL_ROI_MAX_TARGET_PCT, Math.max(RENTAL_ROI_MIN_TARGET_PCT, value));
}

/**
 * A target return typed on a keypad: "7,5" and "7.5" both read as 7.5 whichever mark the keypad
 * types; "5." (typed so far), "7%" and extra decimals (rounded to two places) are read too. Blank is
 * the default. Anything else is undefined, so the input can say so instead of quietly using the
 * default or clamping: not a number, or above 100, which includes "7.555" on a "," keypad (the "."
 * can only group thousands there, so it is 7555).
 */
export function parseTypedTargetReturnPct(text: string, decimalSeparator: DecimalSeparator): number | undefined {
  const trimmed = text.trim();
  const body = trimmed.endsWith("%") ? trimmed.slice(0, -1).trim() : trimmed;
  if (body === "") return trimmed === "" ? RENTAL_ROI_DEFAULT_TARGET_PCT : undefined;
  const match = RENTAL_ROI_TYPED_TARGET.exec(body);
  if (match === null) return undefined;
  const [, whole, mark, fraction = ""] = match;
  if (whole === "" && fraction === "") return undefined;
  const isThousands = mark !== undefined && mark !== decimalSeparator && fraction.length === RENTAL_ROI_THOUSANDS_DIGITS;
  const value = isThousands ? Number(`${whole}${fraction}`) : Number(`${whole || "0"}.${fraction || "0"}`);
  const rounded = Math.round(value * 100) / 100;
  return rounded > RENTAL_ROI_MAX_TARGET_PCT || rounded < RENTAL_ROI_MIN_TARGET_PCT ? undefined : rounded;
}

/** Cents → "+$300" / "-$420" / "$0" (whole dollars). */
export function formatSignedMoneyCents(cents: number): string {
  const text = formatMoneyCents(cents);
  return cents > 0 && text !== "$0" ? `+${text}` : text;
}

/** Cents → "$1,200.50": a breakdown shows cents so its lines visibly add up. */
export function formatExactMoneyCents(cents: number): string {
  return (cents / 100).toLocaleString("en-US", { style: "currency", currency: "USD" });
}

/** The name of a line in a break-even breakdown. */
export function rentalRoiCostLineLabel(category: string): string {
  return RENTAL_ROI_LOAN_LINE_LABELS[category] ?? formatTag(category);
}

/** How a line's monthly amount was worked out: "$7,200.00 ÷ 12 months". */
export function describeCostLineAverage(windowTotalCents: number, months: number): string {
  return `${formatExactMoneyCents(windowTotalCents)} ÷ ${months} month${months === 1 ? "" : "s"}`;
}

/** The period a breakdown averages; a rental that started part-way through says so. */
export function rentalRoiPeriodLabel(windowStart: string, windowEnd: string, months: number): string {
  const end = format(parseISO(windowEnd), "MMM yyyy");
  if (months >= RENTAL_ROI_FULL_WINDOW_MONTHS) {
    return `Average of ${format(parseISO(windowStart), "MMM yyyy")} – ${end} (${months} months)`;
  }
  return `Average of the ${months === 1 ? "1 month" : `${months} months`} it was renting, through ${end}`;
}

/** A gap in words: "$420 short", "$300 ahead", or "Even" when it rounds to $0. */
export function describeGap(cents: number): string {
  const amount = formatMoneyCents(Math.abs(cents));
  if (amount === "$0") return "Even";
  return cents < 0 ? `${amount} short` : `${amount} ahead`;
}

/** A decimal percentage string → "11.5%", or "—" when unknown. */
export function formatRatioPct(value: string | null): string {
  if (value === null) return "—";
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return "—";
  return `${parsed.toFixed(1)}%`;
}

/**
 * The portfolio headline. A target total only makes sense when every
 * property has one, so anything less headlines break-even and says how
 * many properties have a target, rather than adding the two bases together.
 */
export function rentalRoiHeadline(summary: RentalRoiSummary): RentalRoiHeadline {
  if (summary.gap_basis === "target") {
    return {
      title: `You need ${formatMoneyCents(summary.total_target_monthly_cents)}/mo to hit your target`,
      coverage: null,
    };
  }
  const coverage = summary.properties_with_target > 0
    ? `target for ${summary.properties_with_target} of ${summary.property_count} properties`
    : "add a purchase price to see a target";
  return {
    title: `Break-even: ${formatMoneyCents(summary.total_break_even_monthly_cents)}/mo`,
    coverage,
  };
}
