/**
 * utilityDisplay — the website's badge colours for a utility, keyed by the backend slug.
 *
 * The utility's short name and its within-zone order are shared with the phone app and live in
 * `@mygamingassistant/api-client` (`utilityLabel`, `utilitySortOrder`). Only the Tailwind badge
 * classes, which the phone has no use for, stay here. A slug not listed gets the neutral badge.
 */

export interface UtilDisplay {
  label: string;      // short display label
  badgeBg: string;    // Tailwind bg class
  badgeText: string;  // Tailwind text class
}

interface UtilBadge {
  badgeBg: string;
  badgeText: string;
}

export const UTIL_BADGE: Record<string, UtilBadge> = {
  smoke:   { badgeBg: "bg-blue-600",   badgeText: "text-white" },
  flash:   { badgeBg: "bg-yellow-400", badgeText: "text-slate-900" },
  molotov: { badgeBg: "bg-orange-700", badgeText: "text-white" },
  grenade: { badgeBg: "bg-red-600",    badgeText: "text-white" },
  recon:   { badgeBg: "bg-teal-600",   badgeText: "text-white" },
  shock:   { badgeBg: "bg-purple-600", badgeText: "text-white" },
};

export const FALLBACK_UTIL_BADGE: UtilBadge = { badgeBg: "bg-muted", badgeText: "text-foreground" };

/** Safe accessor — the badge colours for any slug. Never throws. */
export function utilBadge(slug: string | undefined | null): UtilBadge {
  return (slug != null && UTIL_BADGE[slug]) || FALLBACK_UTIL_BADGE;
}
