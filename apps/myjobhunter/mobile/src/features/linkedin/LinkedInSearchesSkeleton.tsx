import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { LoadingRegion } from "@platform/mobile";
import LinkedInSearchRowsSkeleton from "./LinkedInSearchRowsSkeleton";

/** The searches' rows while the company's name and the profile's schools load. */
export default function LinkedInSearchesSkeleton() {
  return (
    <LoadingRegion label={MESSAGES.loading} testID="linkedin-searches-skeleton">
      <LinkedInSearchRowsSkeleton />
    </LoadingRegion>
  );
}
