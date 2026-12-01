const US_COUNTRY_CODE = "1";
const US_NATIONAL_DIGITS = 10;

/**
 * "+17135550100" for a US number typed any common way ("(713) 555-0100",
 * "713.555.0100", "+1 713 555 0100"), otherwise null. The server checks it
 * again (backend app/core/us_mobile_number.py) and has the final say.
 */
export function toUsMobileE164(raw: string): string | null {
  const digits = raw.replace(/\D/g, "");
  if (digits.length === US_NATIONAL_DIGITS) return `+${US_COUNTRY_CODE}${digits}`;
  if (digits.length === US_NATIONAL_DIGITS + 1 && digits.startsWith(US_COUNTRY_CODE)) return `+${digits}`;
  return null;
}

/** "(713) 555-0100" for a "+1" number; anything else is shown as stored. */
export function formatUsMobile(e164: string): string {
  const match = /^\+1(\d{3})(\d{3})(\d{4})$/.exec(e164);
  return match ? `(${match[1]}) ${match[2]}-${match[3]}` : e164;
}
