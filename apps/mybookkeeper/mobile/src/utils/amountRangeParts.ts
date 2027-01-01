const RANGE_DASH = "–";

/** A formatted range split where it may break: each figure whole, the dash kept on the first ("$1,501–", "$1,830"). A single amount is one part. */
export function amountRangeParts(text: string): string[] {
  const at = text.indexOf(RANGE_DASH);
  if (at === -1) return [text];
  return [text.slice(0, at + 1), text.slice(at + 1)];
}
