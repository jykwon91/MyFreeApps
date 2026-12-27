import { LINKEDIN_SEARCH_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/linkedInSearchMessages";
import { FormField, LoadingButton, useOpenLink, useTheme } from "@platform/mobile";
import { View } from "react-native";
import { PHONE_LINKEDIN_MESSAGES as PHONE } from "../../constants/linkedIn";
import type { LinkedInSearchRowProps } from "../../types/LinkedInSearchRowProps";

/** One search: its words, editable, and the button that opens them on LinkedIn, as the website's row does. */
export default function LinkedInSearchRow({ search, onChange }: LinkedInSearchRowProps) {
  const { spacing } = useTheme();
  const openLink = useOpenLink();
  const { url } = search;

  async function open(): Promise<void> {
    if (url !== null) await openLink(url);
  }

  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: spacing.sm }} testID={`linkedin-search-${search.id}`}>
      <FormField
        autoCapitalize="none"
        autoComplete="off"
        autoCorrect={false}
        label={search.label}
        onChangeText={(keywords) => onChange(search.id, keywords)}
        onSubmitEditing={() => void open()}
        returnKeyType="search"
        style={{ flex: 1 }}
        value={search.keywords}
      />
      <LoadingButton
        accessibilityHint={PHONE.searchHint}
        accessibilityLabel={MESSAGES.searchFor(search.label)}
        disabled={url === null}
        loadingText={MESSAGES.opening}
        onPress={open}
        style={{ minWidth: PHONE.searchButtonMinWidth }}
        variant="secondary"
      >
        {MESSAGES.search}
      </LoadingButton>
    </View>
  );
}
