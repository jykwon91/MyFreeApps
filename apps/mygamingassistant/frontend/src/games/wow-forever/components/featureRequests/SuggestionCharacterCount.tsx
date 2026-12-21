import { SUGGESTION_COUNTER_FROM } from "@mygamingassistant/api-client/wow/data/featureRequests/suggestCopy";
import { suggestionCounterLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestForm";

interface SuggestionCharacterCountProps {
  id: string;
  length: number;
}

/** "812 / 1000" under the idea box — only once it's getting close to the limit. Read out politely. */
export default function SuggestionCharacterCount({ id, length }: SuggestionCharacterCountProps) {
  return (
    <p id={id} aria-live="polite" className="text-right text-xs text-muted-foreground">
      {length >= SUGGESTION_COUNTER_FROM ? suggestionCounterLabel(length) : null}
    </p>
  );
}
