import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "../constants/linkedInSearchMessages";
import type { LinkedInSearchPreset } from "../types/linkedin/linkedin-search-preset";

/** The term as an exact phrase. Its own quotes would end the phrase early, so they're dropped. */
function phrase(term: string): string {
  return `"${term.replace(/["“”]/g, "").trim()}"`;
}

/**
 * The people searches offered for a company: recruiters, the role when one is known, engineering
 * managers, alumni of each school on the profile (once each), and the company alone.
 */
export function linkedInPeopleSearchPresets(
  companyName: string,
  roleTitle: string | undefined,
  schools: readonly string[],
): LinkedInSearchPreset[] {
  const company = phrase(companyName);
  const role = roleTitle?.trim();
  const presets: LinkedInSearchPreset[] = [{ id: "recruiter", label: MESSAGES.recruiters, keywords: `${company} recruiter` }];
  if (role) presets.push({ id: "role", label: MESSAGES.sameRole, keywords: `${company} ${phrase(role)}` });
  presets.push({ id: "manager", label: MESSAGES.engineeringManagers, keywords: `${company} engineering manager` });
  const seen = new Set<string>();
  for (const school of schools) {
    const name = school.trim();
    const key = name.toLowerCase();
    if (!name || seen.has(key)) continue;
    seen.add(key);
    presets.push({ id: `alumni:${key}`, label: MESSAGES.alumni(name), keywords: `${company} ${phrase(name)}` });
  }
  presets.push({ id: "company", label: MESSAGES.everyone, keywords: company });
  return presets;
}
