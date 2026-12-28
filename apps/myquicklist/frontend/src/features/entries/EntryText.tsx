import { useRef, useState } from "react";
import { ENTRY_COPY } from "@myquicklist/api-client/constants/copy";
import { useIsClamped } from "@/hooks/useIsClamped";

interface EntryTextProps {
  text: string;
  done: boolean;
}

/** A note's words, three lines at most until "Show more". */
export default function EntryText({ text, done }: EntryTextProps) {
  const [expanded, setExpanded] = useState(false);
  const textRef = useRef<HTMLParagraphElement>(null);
  const clamped = useIsClamped(textRef, text);
  const doneClass = done ? "text-muted-foreground line-through" : "";
  const clampClass = expanded ? "" : "line-clamp-3";
  const toggleLabel = expanded ? ENTRY_COPY.showLess : ENTRY_COPY.showMore;
  const showToggle = expanded || clamped;
  return (
    <div>
      <p ref={textRef} className={`whitespace-pre-wrap break-words ${clampClass} ${doneClass}`} data-testid="entry-text">
        {text}
      </p>
      {showToggle ? (
        <button
          type="button"
          onClick={() => setExpanded((open) => !open)}
          aria-expanded={expanded}
          className="min-h-[44px] text-sm font-medium text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
        >
          {toggleLabel}
        </button>
      ) : null}
    </div>
  );
}
