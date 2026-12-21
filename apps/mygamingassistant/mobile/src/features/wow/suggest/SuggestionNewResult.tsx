import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import type { NewVerdictResponse } from "@mygamingassistant/api-client/wow/types/featureRequests/newVerdictResponse";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ResultHeading from "./ResultHeading";
import StoryCardView from "./StoryCardView";

interface SuggestionNewResultProps {
  response: NewVerdictResponse;
  onLooksRight: () => void;
  onNotWhatIMeant: () => void;
}

/** A new idea, refined: "Here's how I understood it", the story with its criteria, and the two ways on. */
export default function SuggestionNewResult({ response, onLooksRight, onNotWhatIMeant }: SuggestionNewResultProps) {
  const { colors, spacing, fontSize } = useTheme();
  return (
    <View style={{ gap: spacing.md }}>
      <ResultHeading>{SUGGEST_COPY.newHeading}</ResultHeading>
      <StoryCardView expanded mine={false} status={null} story={response.story} />
      <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{SUGGEST_COPY.newReview}</Text>
      <LoadingButton onPress={onLooksRight}>{SUGGEST_UI.looksRight}</LoadingButton>
      <LoadingButton onPress={onNotWhatIMeant} variant="secondary">
        {SUGGEST_UI.notWhatIMeant}
      </LoadingButton>
    </View>
  );
}
