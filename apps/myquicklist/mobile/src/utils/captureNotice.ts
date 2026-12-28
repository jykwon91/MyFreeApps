import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { NEAR_LIMIT_REMAINING } from "@myquicklist/api-client/constants/entryLimits";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";

/** What the note box says under it: that a paste was cut (to `max`), how many characters are left near the limit, or nothing. */
export function captureNotice(pasteCut: boolean, left: number, max: string): string | null {
  if (pasteCut) return CAPTURE_COPY.pasteTruncated(max);
  if (left <= NEAR_LIMIT_REMAINING) return CAPTURE_COPY.nearLimit(formatCount(left));
  return null;
}
