import type { OrgRole } from "../types/organization/OrgRole";
import type { TaxProfile } from "../types/tax-profile/TaxProfile";
import { canCompleteOnboarding } from "./canCompleteOnboarding";

/**
 * Whether to send this member to the first-time tax questions: their workspace's profile says they're unanswered and
 * they may answer them. Never while the profile is loading or couldn't load, so the app isn't held up waiting for it.
 */
export function needsOnboarding(profile: TaxProfile | undefined, role: OrgRole | null): boolean {
  return profile !== undefined && !profile.onboarding_completed && canCompleteOnboarding(role);
}
