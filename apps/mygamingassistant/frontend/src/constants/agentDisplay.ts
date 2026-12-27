/**
 * agentDisplay — display metadata for Valorant agents (the agent-filter layer).
 *
 * Valorant utilities are agent-specific (Sova's Recon/Shock Bolt), so the map
 * page gains an agent dimension above the utility chips. This module owns:
 *   - per-role badge colors so a Valorant lineup's utility badge is colored by
 *     its agent's role (the utilityDisplay slug map only covers a handful of
 *     the ~90 abilities; unknowns would otherwise render gray "Util")
 *   - lineupUtilDisplay(), which resolves a lineup's utility_type to a display
 *     blob: Valorant abilities use the backend name + role color; CS2 grenades
 *     keep the existing slug-keyed utilityDisplay verbatim.
 *
 * CS2 has no agent dimension — every helper here degrades to the CS2 path when
 * the utility has no agent.
 */
import type { UtilityTypeRead } from "@mygamingassistant/api-client/types/game";
import { utilityLabel } from "@mygamingassistant/api-client/utils/lineupLabels";
import { utilBadge, type UtilDisplay } from "@/constants/utilityDisplay";

interface RoleColor {
  badgeBg: string;
  badgeText: string;
}

// Per-role badge colors. Initiator stays teal to match utilityDisplay's
// existing `recon` color (Sova is an Initiator) so the badge color doesn't
// shift for the already-shipped Recon Bolt lineups.
const ROLE_COLOR: Record<string, RoleColor> = {
  Duelist:    { badgeBg: "bg-red-600",    badgeText: "text-white" },
  Initiator:  { badgeBg: "bg-teal-600",   badgeText: "text-white" },
  Controller: { badgeBg: "bg-violet-600", badgeText: "text-white" },
  Sentinel:   { badgeBg: "bg-amber-500",  badgeText: "text-slate-900" },
};

const FALLBACK_ROLE_COLOR: RoleColor = { badgeBg: "bg-muted", badgeText: "text-foreground" };

/** Badge color tokens for an agent role. Falls back to neutral for null /
 *  unknown roles. Never throws. */
export function agentRoleColor(role: string | null | undefined): RoleColor {
  return (role != null && ROLE_COLOR[role]) || FALLBACK_ROLE_COLOR;
}

/**
 * Resolve a lineup's utility_type to display metadata.
 *
 * Valorant (utility has an agent): the badge is coloured by the agent's role, since the
 * slug-keyed badge map covers only a few abilities. Anything else: the slug-keyed badge.
 * The label is the shared one (the server's name for an ability or a utility with no short name).
 */
export function lineupUtilDisplay(ut: UtilityTypeRead | null | undefined): UtilDisplay {
  const label = utilityLabel(ut);
  if (ut?.agent) return { label, ...agentRoleColor(ut.agent.role) };
  return { label, ...utilBadge(ut?.slug) };
}
