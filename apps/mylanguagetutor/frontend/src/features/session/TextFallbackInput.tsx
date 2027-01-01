import { useState, type FormEvent, type RefObject } from "react";
import { LoadingButton } from "@platform/ui";
import { MAX_TURN_CHARS } from "@mylanguagetutor/api-client/constants/turnLimits";
import { PRACTICE_COPY } from "@mylanguagetutor/api-client/constants/practiceCopy";

interface TextFallbackInputProps {
  label: string;
  placeholder: string;
  busy: boolean;
  /** False while the check that gates starting the conversation is not done: Send waits. */
  canSend: boolean;
  onSend: (text: string) => void;
  /** Words of a turn that was refused before it had a bubble: put back in the field. */
  restore?: string;
  inputRef?: RefObject<HTMLInputElement | null>;
}

/**
 * Typed practice: for browsers without speech recognition, or when the mic is off. The field stays
 * editable (and focused) while a reply streams, so the learner keeps typing; only sending waits.
 */
export default function TextFallbackInput({
  label,
  placeholder,
  busy,
  canSend,
  onSend,
  restore,
  inputRef,
}: TextFallbackInputProps) {
  const [text, setText] = useState("");
  const trimmed = text.trim();
  const [seenRestore, setSeenRestore] = useState<string>();

  // Adjusted while rendering, as the words to put back only ever change with the props.
  if (restore !== seenRestore) {
    setSeenRestore(restore);
    if (restore) setText((current) => current || restore);
    // "Try again" sent them, so they're no longer waiting to be sent.
    else if (busy && seenRestore) setText((current) => (current === seenRestore ? "" : current));
  }

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!trimmed || busy || !canSend) return;
    onSend(trimmed);
    setText("");
  };

  return (
    <form onSubmit={submit} className="space-y-1">
      <label htmlFor="practice-text" className="text-xs font-medium text-muted-foreground">
        {label}
      </label>
      <div className="flex gap-2">
        <input
          id="practice-text"
          ref={inputRef}
          type="text"
          value={text}
          onChange={(event) => setText(event.target.value)}
          maxLength={MAX_TURN_CHARS}
          placeholder={placeholder}
          autoComplete="off"
          className="min-h-[44px] flex-1 rounded-md border bg-background px-3 text-sm focus:outline-none focus:ring-2 focus:ring-primary"
        />
        <LoadingButton type="submit" isLoading={busy} loadingText={PRACTICE_COPY.sending} disabled={!trimmed || !canSend}>
          {PRACTICE_COPY.send}
        </LoadingButton>
      </div>
    </form>
  );
}
