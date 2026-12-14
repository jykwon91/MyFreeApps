import { useState } from "react";
import { useListEducationQuery } from "../store/educationApi";
import type { LinkedInSearch } from "../types/linkedin/linkedin-search";
import { linkedInPeopleSearchPresets } from "../utils/linkedInPeopleSearchPresets";
import { linkedInPeopleSearchUrl } from "../utils/linkedInPeopleSearchUrl";

/**
 * The "Find on LinkedIn" panel's searches for one company, with the words the user has changed.
 * Loading until the company's name and the profile's schools are known; if the schools can't be
 * loaded, the other searches still show. Key the panel by company, so edits don't follow to another.
 */
export function useLinkedInSearches(companyName: string | undefined, roleTitle: string | undefined) {
  const education = useListEducationQuery();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const isLoading = companyName === undefined || (!education.data && !education.isError);
  const schools = education.data?.items.map(({ school }) => school) ?? [];
  const searches: LinkedInSearch[] = isLoading
    ? []
    : linkedInPeopleSearchPresets(companyName, roleTitle, schools).map((preset) => {
        const keywords = edits[preset.id] ?? preset.keywords;
        return { ...preset, keywords, url: linkedInPeopleSearchUrl(keywords) };
      });

  return {
    searches,
    isLoading,
    areSchoolsMissing: !education.data && education.isError,
    retrySchools: async (): Promise<void> => {
      await education.refetch();
    },
    setKeywords: (id: string, keywords: string) => setEdits((current) => ({ ...current, [id]: keywords })),
  };
}
