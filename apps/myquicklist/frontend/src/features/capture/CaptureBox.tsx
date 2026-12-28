import { useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { LoadingButton } from "@platform/ui";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { ENTRY_TEXT_MAX_LENGTH } from "@myquicklist/api-client/constants/entryLimits";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";

const FIELD_ID = "capture-text";
const COUNTER_ID = "capture-count";

interface CaptureBoxProps {
  save: (text: string) => Promise<boolean>;
  isSaving: boolean;
  onSaved: () => void;
}

/**
 * The note box. Enter saves (unless an input method is composing), Shift+Enter
 * is a new line. While saving the words stay put, read-only; once saved the
 * box clears and takes focus again, and a failed save leaves them there.
 */
export default function CaptureBox({ save, isSaving, onSaved }: CaptureBoxProps) {
  const [text, setText] = useState("");
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const canSave = text.trim() !== "" && !isSaving;

  async function submit() {
    if (!canSave) return;
    if (await save(text)) {
      setText("");
      onSaved();
    }
    fieldRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-2">
      <label htmlFor={FIELD_ID} className="sr-only">
        {CAPTURE_COPY.fieldLabel}
      </label>
      <textarea
        id={FIELD_ID}
        ref={fieldRef}
        autoFocus
        rows={4}
        value={text}
        maxLength={ENTRY_TEXT_MAX_LENGTH}
        readOnly={isSaving}
        aria-describedby={COUNTER_ID}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        className="w-full resize-y rounded-lg border bg-card p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring read-only:opacity-70"
      />
      <div className="flex items-center justify-between gap-3">
        <span id={COUNTER_ID} className="text-xs text-muted-foreground" data-testid="capture-count">
          {CAPTURE_COPY.counter(formatCount(text.length), formatCount(ENTRY_TEXT_MAX_LENGTH))}
        </span>
        <LoadingButton
          type="submit"
          isLoading={isSaving}
          loadingText={CAPTURE_COPY.saving}
          disabled={text.trim() === ""}
          className="min-h-[44px] min-w-[88px]"
        >
          {CAPTURE_COPY.save}
        </LoadingButton>
      </div>
    </form>
  );
}
