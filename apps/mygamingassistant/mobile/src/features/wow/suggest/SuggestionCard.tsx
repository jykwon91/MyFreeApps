import type { AboutYouState } from "@mygamingassistant/api-client/wow/types/featureRequests/aboutYouState";
import type { SuggestionSubmitState } from "@mygamingassistant/api-client/wow/types/featureRequests/suggestionSubmitState";
import { useTheme } from "@platform/mobile";
import type { ComponentRef, Ref } from "react";
import { TextInput, View } from "react-native";
import { SUGGEST_TEST_IDS } from "../../../constants/wowSuggest";
import SuggestionClarify from "./SuggestionClarify";
import SuggestionDuplicateResult from "./SuggestionDuplicateResult";
import SuggestionForm from "./SuggestionForm";
import SuggestionNewResult from "./SuggestionNewResult";

interface SuggestionCardProps {
  submit: SuggestionSubmitState;
  aboutYou: AboutYouState;
  ideaRef: Ref<ComponentRef<typeof TextInput>>;
  onEditIdea: () => void;
  onViewOnBoard: (storyId: string) => void;
}

/** The form's card: the form, the clarifying question, or what came back, swapped in place. */
export default function SuggestionCard({ submit, aboutYou, ideaRef, onEditIdea, onViewOnBoard }: SuggestionCardProps) {
  const { colors, spacing, radius } = useTheme();
  const { view } = submit;
  return (
    <View
      style={{ gap: spacing.md, padding: spacing.lg, borderWidth: 1, borderRadius: radius.md, borderColor: colors.border, backgroundColor: colors.card }}
      testID={SUGGEST_TEST_IDS.card}
    >
      {view.view === "compose" ? (
        <SuggestionForm aboutYou={aboutYou} correcting={view.correcting} failure={view.failure} ideaRef={ideaRef} onEditIdea={onEditIdea} submit={submit} />
      ) : null}
      {view.view === "clarify" ? <SuggestionClarify aboutYou={aboutYou} failure={view.failure} question={view.question} answerRef={ideaRef} submit={submit} /> : null}
      {view.view === "new" ? <SuggestionNewResult onLooksRight={submit.startOver} onNotWhatIMeant={submit.correct} response={view.response} /> : null}
      {view.view === "duplicate" ? <SuggestionDuplicateResult onSendAnother={submit.startOver} onViewOnBoard={onViewOnBoard} response={view.response} /> : null}
    </View>
  );
}
