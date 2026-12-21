import { suggestionCounterLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestForm";

interface SuggestionCharacterCountProps {
  id: string;
  length: number;
  /** The box's limit; the idea box's unless given. */
  max?: number;
}

/** "812 / 1000" under a box, from the first character. Read out politely. */
export default function SuggestionCharacterCount({ id, length, max }: SuggestionCharacterCountProps) {
  return (
    <p id={id} aria-live="polite" className="text-right text-xs text-muted-foreground">
      {suggestionCounterLabel(length, max)}
    </p>
  );
}
