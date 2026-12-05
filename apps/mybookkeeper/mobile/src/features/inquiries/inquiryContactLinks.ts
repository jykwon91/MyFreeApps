const MIN_PHONE_DIGITS = 7;
const MAX_PHONE_DIGITS = 15;

/**
 * An extension can't go in a tel: link, so it's dropped, and only a leading + survives.
 * Free text that isn't one plain number gets no link: stripping 1-800-FLOWERS or
 * two numbers down to digits would ring the wrong person.
 */
function dialablePhone(phone: string | null): string {
  const number = (phone ?? "").trim().replace(/\s*(?:ext\.?|x)\s*\d+$/i, "");
  const digits = number.replace(/\D/g, "");
  if (!/^\+?[\d\s().-]+$/.test(number) || digits.length < MIN_PHONE_DIGITS || digits.length > MAX_PHONE_DIGITS) return "";
  return number.startsWith("+") ? `+${digits}` : digits;
}

function emailLink(address: string, label: string, spoken: string): { label: string; spoken: string; url: string }[] {
  return address ? [{ label, spoken, url: `mailto:${encodeURIComponent(address)}` }] : [];
}

export function contactLinks(
  name: string,
  email: string | null,
  phone: string | null,
  alternateEmail: string | null = null,
): { label: string; spoken: string; url: string }[] {
  const dialable = dialablePhone(phone);
  const address = email?.trim() ?? "";
  const alternate = alternateEmail?.trim() ?? "";
  return [
    ...(dialable
      ? [
          { label: `Call ${phone}`, spoken: `Call ${name}, ${phone}`, url: `tel:${dialable}` },
          { label: `Text ${phone}`, spoken: `Text ${name}, ${phone}`, url: `sms:${dialable}` },
        ]
      : []),
    ...emailLink(address, `Email ${address}`, `Email ${name}, ${address}`),
    ...emailLink(alternate, `Email ${alternate} (alternate)`, `Email ${name} at their alternate address, ${alternate}`),
  ];
}
