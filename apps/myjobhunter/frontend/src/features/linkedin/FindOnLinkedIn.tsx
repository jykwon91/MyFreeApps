import { LoadingButton } from "@platform/ui";
import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { useLinkedInSearches } from "@myjobhunter/api-client/hooks/useLinkedInSearches";
import type { FindOnLinkedInProps } from "@/types/linkedin/find-on-linkedin-props";
import LinkedInSearchesSkeleton from "./LinkedInSearchesSkeleton";
import LinkedInSearchRow from "./LinkedInSearchRow";

/**
 * Ready-made LinkedIn people searches for a company. They're plain links: only the user's click
 * opens LinkedIn. Key it by company, so edited words don't follow to another one.
 */
export default function FindOnLinkedIn({ companyName, roleTitle }: FindOnLinkedInProps) {
  const { searches, isLoading, areSchoolsMissing, retrySchools, setKeywords } = useLinkedInSearches(companyName, roleTitle);
  return (
    <section aria-label={MESSAGES.heading}>
      <h2 className="text-sm font-medium">{MESSAGES.heading}</h2>
      <p className="text-xs text-muted-foreground mt-1 mb-3">{MESSAGES.hint}</p>
      {isLoading ? (
        <LinkedInSearchesSkeleton />
      ) : (
        <ul className="space-y-3">
          {searches.map((search) => (
            <LinkedInSearchRow key={search.id} search={search} onChange={setKeywords} />
          ))}
        </ul>
      )}
      {areSchoolsMissing ? (
        <div className="flex flex-wrap items-center gap-2 mt-3">
          <p role="alert" className="text-sm text-destructive">{MESSAGES.schoolsFailed}</p>
          <LoadingButton variant="secondary" isLoading={false} loadingText={MESSAGES.retry} onClick={() => void retrySchools()} className="min-h-[44px]">
            {MESSAGES.retry}
          </LoadingButton>
        </div>
      ) : null}
    </section>
  );
}
