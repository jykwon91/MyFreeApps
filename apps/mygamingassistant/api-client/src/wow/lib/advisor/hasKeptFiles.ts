import type { AdvisorUploads } from "../../types/advisor/advisorUploads";

/**
 * Whether files are kept for this character (the full name, "Test Character"): their bags, or their craft cooldowns in the crafting file.
 * Another character's files don't count, matching what the advice reads (`useAdvisor`, `cooldownFlags`).
 */
export function hasKeptFiles(uploads: AdvisorUploads, fullName: string | null): boolean {
  if (fullName === null) return false;
  const full = fullName.toLowerCase();
  const first = full.split(" ")[0];
  return uploads.bags[full] !== undefined || (uploads.log !== null && (uploads.log.cooldowns[full] !== undefined || uploads.log.cooldowns[first] !== undefined));
}
