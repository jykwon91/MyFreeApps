import StoryCard from "@/games/wow-forever/components/featureRequests/StoryCard";
import FocusHeading from "@/games/wow-forever/components/shared/FocusHeading";
import { RESULT_PRIMARY_ACTION, RESULT_SECONDARY_ACTION } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestStyles";
import { SUGGEST_COPY } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { playersAskedLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/featureRequestFormat";
import type { DuplicateVerdictResponse } from "@mygamingassistant/api-client/wow/types/featureRequests/duplicateVerdictResponse";
import { SUGGEST_UI } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestUiCopy";

interface SuggestionDuplicateResultProps {
  response: DuplicateVerdictResponse;
  onViewOnBoard: (storyId: string) => void;
  onSendAnother: () => void;
}

/** Already asked: the existing story with its new count, "View on board", and what this idea added. No "Me too" — it counted. */
export default function SuggestionDuplicateResult({ response, onViewOnBoard, onSendAnother }: SuggestionDuplicateResultProps) {
  const { story, nuance_note: nuanceNote } = response;
  return (
    <div className="space-y-4">
      <FocusHeading>{response.voted ? SUGGEST_COPY.duplicateHeading : SUGGEST_COPY.duplicateNoVoteHeading}</FocusHeading>
      <StoryCard story={story} status={story.status} mine expanded={false}>
        <p data-row="votes" className="pt-1 text-sm text-muted-foreground">
          {playersAskedLabel(story.vote_count)}
        </p>
      </StoryCard>
      {nuanceNote !== null ? (
        <p className="text-sm">
          <span className="font-medium">{SUGGEST_UI.alsoNoted}</span>
          {nuanceNote}
        </p>
      ) : null}
      <div className="flex flex-col gap-2 sm:flex-row">
        <button type="button" onClick={() => onViewOnBoard(story.id)} className={RESULT_PRIMARY_ACTION}>
          {SUGGEST_UI.viewOnBoard}
        </button>
        <button type="button" onClick={onSendAnother} className={RESULT_SECONDARY_ACTION}>
          {SUGGEST_UI.sendAnother}
        </button>
      </div>
    </div>
  );
}
