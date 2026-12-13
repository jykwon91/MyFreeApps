import { safeLinkUrl } from "@platform/core/utils/safeLinkUrl";
import { WEB_LINK_SCHEMES } from "../constants/webLinkSchemes";
import { isPlainEmailAddress } from "./isPlainEmailAddress";

/** A `mailto:` link for a person's email, or null when it isn't one plain address a mail app can't read as more. */
export function personEmailUrl(email: string): string | null {
  const address = email.trim();
  return isPlainEmailAddress(address) ? `mailto:${address}` : null;
}

/** A person's profile link when it's http or https, or null so it shows as plain text. */
export function personProfileUrl(url: string): string | null {
  return safeLinkUrl(url, WEB_LINK_SCHEMES);
}
