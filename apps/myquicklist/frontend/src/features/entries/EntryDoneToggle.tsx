import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";

interface EntryDoneToggleProps {
  text: string;
  done: boolean;
  disabled: boolean;
  onToggle: (done: boolean) => void;
}

/** A checklist note's done box, with the whole 44px square as its target. */
export default function EntryDoneToggle({ text, done, disabled, onToggle }: EntryDoneToggleProps) {
  return (
    <label className="flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center">
      <input
        type="checkbox"
        checked={done}
        disabled={disabled}
        onChange={(event) => onToggle(event.target.checked)}
        aria-label={ENTRY_COPY.doneLabel(text)}
        className="h-5 w-5 cursor-pointer accent-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
    </label>
  );
}
