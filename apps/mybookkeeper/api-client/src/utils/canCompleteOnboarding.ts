import { ONBOARDING_ROLES } from "../constants/onboarding";
import type { OrgRole } from "../types/organization/OrgRole";

/** Owners and admins: the server refuses to finish the tax questions for anyone else. Null while the role isn't known. */
export function canCompleteOnboarding(role: OrgRole | null): boolean {
  return role !== null && ONBOARDING_ROLES.includes(role);
}
