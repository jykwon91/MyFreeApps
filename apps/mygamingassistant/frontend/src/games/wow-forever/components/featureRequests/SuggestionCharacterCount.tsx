import { suggestionCounterLabel } from "@mygamingassistant/api-client/wow/lib/featureRequests/suggestForm";

interface SuggestionCharacterCountProps {
  id: string;
  length: number;
  /** The box's limit; the idea box's unless given. */
  max?: number;
}

/** "812 / 1000" under a box, from the first character. Reached through aria-describedby on the box, not announced per keystroke. */
export default function SuggestionCharacterCount({ id, length, max }: SuggestionCharacterCountProps) {
  return (
    <p id={id} className="text-right text-xs text-muted-foreground">
      {suggestionCounterLabel(length, max)}
    </p>
  );
}
