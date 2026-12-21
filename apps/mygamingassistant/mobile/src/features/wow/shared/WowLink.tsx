import { useNavigation, useRouter } from "expo-router";
import type { ReactNode } from "react";
import { routeBelow } from "../../../utils/routeBelow";
import { wowPhoneHref } from "../../../utils/wowPhoneHref";
import { wowRoutePath } from "../../../utils/wowRoutePath";

interface WowLinkProps {
  /** The website's path for what is linked to, query included. */
  href: string;
  /** Draws the link; `open` goes there. */
  children: (open: () => void) => ReactNode;
  /** Stands in while the app doesn't have that page: plain text, or (left out) nothing. */
  fallback?: ReactNode;
  /** The screen underneath is already the page this names (a recipe's page, opened from it): go back to it even though the link carries a query. */
  isBackToBelow?: boolean;
}

/**
 * A link to another WoW page, which is only a link once the app has that page. A link to the screen directly
 * underneath goes back to it, so hopping between a race and a class doesn't pile up copies.
 */
export default function WowLink({ href, children, fallback = null, isBackToBelow = false }: WowLinkProps) {
  const router = useRouter();
  const navigation = useNavigation();
  const target = wowPhoneHref(href);
  if (target === null) return fallback;
  return children(() => {
    const below = routeBelow(navigation.getState());
    if (below && wowRoutePath(below) === (isBackToBelow ? String(target).split("?")[0] : target)) router.back();
    else router.push(target);
  });
}
