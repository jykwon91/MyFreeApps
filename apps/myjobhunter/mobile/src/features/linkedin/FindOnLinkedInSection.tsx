import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { useLinkedInSearches } from "@myjobhunter/api-client/hooks/useLinkedInSearches";
import { SectionError, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import type { FindOnLinkedInSectionProps } from "../../types/FindOnLinkedInSectionProps";
import SectionHeading from "../applicationDetail/SectionHeading";
import SectionSkeletonCards from "../applicationDetail/SectionSkeletonCards";
import LinkedInSearchRow from "./LinkedInSearchRow";

/** LinkedIn people searches for a company, as on the website. Only a press opens LinkedIn. */
export default function FindOnLinkedInSection({ companyName, roleTitle }: FindOnLinkedInSectionProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { searches, isLoading, areSchoolsMissing, retrySchools, setKeywords } = useLinkedInSearches(companyName, roleTitle);
  return (
    <View style={{ gap: spacing.md }} testID="find-on-linkedin">
      <SectionHeading title={MESSAGES.heading} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{MESSAGES.hint}</Text>
      {isLoading ? (
        <SectionSkeletonCards label={MESSAGES.loading} testID="linkedin-skeleton" />
      ) : (
        <>
          {areSchoolsMissing ? <SectionError message={MESSAGES.schoolsFailed} onRetry={retrySchools} retryLabel={MESSAGES.retry} /> : null}
          {searches.map((search) => (
            <LinkedInSearchRow key={search.id} onChangeKeywords={setKeywords} search={search} />
          ))}
        </>
      )}
    </View>
  );
}
