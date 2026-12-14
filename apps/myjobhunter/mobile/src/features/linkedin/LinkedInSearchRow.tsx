import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { FIELD_PRESETS, FormField, LoadingButton, useOpenLink, useTheme } from "@platform/mobile";
import { View } from "react-native";
import type { LinkedInSearchRowProps } from "../../types/LinkedInSearchRowProps";

/** One search: its words, editable, and the button that opens LinkedIn with them. */
export default function LinkedInSearchRow({ search, onChangeKeywords }: LinkedInSearchRowProps) {
  const { spacing } = useTheme();
  const openLink = useOpenLink();
  const { url } = search;
  return (
    <View style={{ gap: spacing.sm }}>
      <FormField {...FIELD_PRESETS.otherDetails} label={search.label} onChangeText={(words) => onChangeKeywords(search.id, words)} value={search.keywords} />
      <LoadingButton
        accessibilityLabel={MESSAGES.searchFor(search.label)}
        disabled={url === null}
        loadingText={MESSAGES.opening}
        onPress={async () => {
          if (url !== null) await openLink(url);
        }}
        variant="secondary"
      >
        {MESSAGES.search}
      </LoadingButton>
    </View>
  );
}
