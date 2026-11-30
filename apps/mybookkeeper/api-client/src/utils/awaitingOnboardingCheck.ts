import type { OrgRole } from "../types/organization/OrgRole";
import type { TaxProfile } from "../types/tax-profile/TaxProfile";
import { canCompleteOnboarding } from "./canCompleteOnboarding";

/**
 * Whether the profile that decides if `role` gets the first-time tax questions is still on its way, so the app
 * waits rather than open and then be replaced by them. A failed read (offline, a server error) lets the app in.
 */
export function awaitingOnboardingCheck(profile: TaxProfile | undefined, role: OrgRole | null, hasFailed: boolean): boolean {
  return canCompleteOnboarding(role) && profile === undefined && !hasFailed;
}
