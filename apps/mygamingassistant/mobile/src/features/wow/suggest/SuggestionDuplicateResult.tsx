import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";
import { playersAskedLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import type { DuplicateVerdictResponse } from "@mygamingassistant/api-client/wow/types/featureRequests/duplicateVerdictResponse";
import { LoadingButton, useTheme } from "@platform/mobile";
import { Text, View } from "react-native";
import ResultHeading from "./ResultHeading";
import StoryCardView from "./StoryCardView";

interface SuggestionDuplicateResultProps {
  response: DuplicateVerdictResponse;
  onViewOnBoard: (storyId: string) => void;
  onSendAnother: () => void;
}

/** Already asked: the existing story with its new count, "View on board", and what this idea added. No "Me too": it counted. */
export default function SuggestionDuplicateResult({ response, onViewOnBoard, onSendAnother }: SuggestionDuplicateResultProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { story, nuance_note: nuanceNote } = response;
  return (
    <View style={{ gap: spacing.md }}>
      <ResultHeading>{response.voted ? SUGGEST_COPY.duplicateHeading : SUGGEST_COPY.duplicateNoVoteHeading}</ResultHeading>
      <StoryCardView expanded={false} mine status={story.status} story={story}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{playersAskedLabel(story.vote_count)}</Text>
      </StoryCardView>
      {nuanceNote !== null ? (
        <Text style={{ fontSize: fontSize.sm, color: colors.foreground }}>
          <Text style={{ fontWeight: "500" }}>{SUGGEST_UI.alsoNoted}</Text>
          {nuanceNote}
        </Text>
      ) : null}
      <LoadingButton onPress={() => onViewOnBoard(story.id)}>{SUGGEST_UI.viewOnBoard}</LoadingButton>
      <LoadingButton onPress={onSendAnother} variant="secondary">
        {SUGGEST_UI.sendAnother}
      </LoadingButton>
    </View>
  );
}
