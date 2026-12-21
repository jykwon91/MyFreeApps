import StoryCard from "@/games/wow-forever/components/featureRequests/StoryCard";
import FocusHeading from "@/games/wow-forever/components/shared/FocusHeading";
import { RESULT_PRIMARY_ACTION, RESULT_SECONDARY_ACTION } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestStyles";
import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import type { NewVerdictResponse } from "@mygamingassistant/api-client/wow/types/featureRequests/newVerdictResponse";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";

interface SuggestionNewResultProps {
  response: NewVerdictResponse;
  onLooksRight: () => void;
  onNotWhatIMeant: () => void;
}

/** A new idea, refined: "Here's how I understood it", the story with its criteria, and the two ways on. */
export default function SuggestionNewResult({ response, onLooksRight, onNotWhatIMeant }: SuggestionNewResultProps) {
  return (
    <div className="space-y-4">
      <FocusHeading>{SUGGEST_COPY.newHeading}</FocusHeading>
      <StoryCard story={response.story} status={null} mine={false} expanded />
      <p className="text-sm text-muted-foreground">{SUGGEST_COPY.newReview}</p>
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={onLooksRight} className={RESULT_PRIMARY_ACTION}>
          {SUGGEST_UI.looksRight}
        </button>
        <button type="button" onClick={onNotWhatIMeant} className={RESULT_SECONDARY_ACTION}>
          {SUGGEST_UI.notWhatIMeant}
        </button>
      </div>
    </div>
  );
}
