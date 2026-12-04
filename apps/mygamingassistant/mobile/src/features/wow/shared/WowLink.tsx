import { useRouter } from "expo-router";
import type { ReactNode } from "react";
import { wowPhoneHref } from "../../../utils/wowPhoneHref";

interface WowLinkProps {
  /** The website's path for what is linked to, query included. */
  href: string;
  /** Draws the link; `open` goes there. */
  children: (open: () => void) => ReactNode;
  /** Stands in while the app doesn't have that page: plain text, or (left out) nothing. */
  fallback?: ReactNode;
}

/** A link to another WoW page, which is only a link once the app has that page. */
export default function WowLink({ href, children, fallback = null }: WowLinkProps) {
  const router = useRouter();
  const target = wowPhoneHref(href);
  if (target === null) return fallback;
  return children(() => router.push(target));
}
