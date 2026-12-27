import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { useLinkedInSearches } from "@myjobhunter/api-client/hooks/useLinkedInSearches";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { FindOnLinkedInProps } from "../../types/FindOnLinkedInProps";
import SectionHeading from "../applicationDetail/SectionHeading";
import LinkedInSearchRow from "./LinkedInSearchRow";
import LinkedInSearchesSkeleton from "./LinkedInSearchesSkeleton";

/**
 * Ready-made LinkedIn people searches for a company, as the website's panel. They only open LinkedIn
 * when pressed. Key it by company, so edited words don't follow to another one.
 */
export default function FindOnLinkedIn({ companyName, roleTitle }: FindOnLinkedInProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { searches, isLoading, areSchoolsMissing, retrySchools, setKeywords } = useLinkedInSearches(companyName, roleTitle);
  return (
    <View style={{ gap: spacing.md }} testID="find-on-linkedin">
      <View style={{ gap: spacing.xs }}>
        <SectionHeading title={MESSAGES.heading} />
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.hint}</Text>
      </View>
      {isLoading ? (
        <LinkedInSearchesSkeleton />
      ) : (
        <View style={{ gap: spacing.md }}>
          {searches.map((search) => (
            <LinkedInSearchRow key={search.id} onChange={setKeywords} search={search} />
          ))}
        </View>
      )}
      {areSchoolsMissing ? <SectionError message={MESSAGES.schoolsFailed} onRetry={retrySchools} retryLabel={MESSAGES.retry} /> : null}
    </View>
  );
}
