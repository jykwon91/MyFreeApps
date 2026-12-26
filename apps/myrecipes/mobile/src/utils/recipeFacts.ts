import { formatMinutes } from "@myrecipes/api-client/utils/formatMinutes";
import type { VersionResponse } from "@myrecipes/api-client/types/recipe/version";

/** Labelled servings and times, leaving out any that are missing, as the website does; zero minutes still shows, and long ones read as hours, as on the discovery cards. */
export function recipeFacts(
  version: Pick<VersionResponse, "servings" | "prep_minutes" | "cook_minutes">,
): { label: string; value: string }[] {
  const facts: { label: string; value: string }[] = [];
  if (version.servings !== null && version.servings !== "") facts.push({ label: "Servings", value: version.servings });
  if (version.prep_minutes !== null) facts.push({ label: "Prep", value: formatMinutes(version.prep_minutes) });
  if (version.cook_minutes !== null) facts.push({ label: "Cook", value: formatMinutes(version.cook_minutes) });
  return facts;
}
