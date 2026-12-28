import { useState, type ClipboardEvent, type FormEvent, type KeyboardEvent, type RefObject } from "react";
import { LoadingButton } from "@platform/ui";
import { CAPTURE_COPY } from "@myquicklist/api-client/constants/copy";
import { ENTRY_TEXT_MAX_LENGTH, NEAR_LIMIT_REMAINING } from "@myquicklist/api-client/constants/entryLimits";
import { formatCount } from "@myquicklist/api-client/utils/formatCount";
import { isComposingKey } from "@/utils/isComposingKey";

const FIELD_ID = "capture-text";
const COUNTER_ID = "capture-count";
const NOTICE_ID = "capture-notice";
const MAX = formatCount(ENTRY_TEXT_MAX_LENGTH);

interface CaptureBoxProps {
  fieldRef: RefObject<HTMLTextAreaElement | null>;
  save: (text: string) => Promise<boolean>;
  isSaving: boolean;
  onSaved: () => void;
}

/**
 * The note box. Enter saves (unless an input method is composing), Shift+Enter
 * is a new line. While saving the words stay put, read-only; once saved the
 * box clears and takes focus again, and a failed save leaves them there. Near
 * the limit it says how many characters are left, and a paste that didn't
 * fit says it was cut.
 */
export default function CaptureBox({ fieldRef, save, isSaving, onSaved }: CaptureBoxProps) {
  const [text, setText] = useState("");
  const [pasteCut, setPasteCut] = useState(false);
  const canSave = text.trim() !== "" && !isSaving;
  const left = ENTRY_TEXT_MAX_LENGTH - text.length;
  const nearLimit = left <= NEAR_LIMIT_REMAINING;

  async function submit() {
    if (!canSave) return;
    if (await save(text)) {
      setText("");
      setPasteCut(false);
      onSaved();
    }
    fieldRef.current?.focus();
  }

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void submit();
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey || isComposingKey(event.nativeEvent)) return;
    event.preventDefault();
    void submit();
  }

  function handlePaste(event: ClipboardEvent<HTMLTextAreaElement>) {
    const field = event.currentTarget;
    const selected = field.selectionEnd - field.selectionStart;
    const room = ENTRY_TEXT_MAX_LENGTH - (field.value.length - selected);
    setPasteCut(event.clipboardData.getData("text").length > room);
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
        placeholder={CAPTURE_COPY.placeholder}
        enterKeyHint="done"
        maxLength={ENTRY_TEXT_MAX_LENGTH}
        readOnly={isSaving}
        aria-describedby={`${COUNTER_ID} ${NOTICE_ID}`}
        onChange={(event) => setText(event.target.value)}
        onKeyDown={handleKeyDown}
        onPaste={handlePaste}
        className="w-full resize-y rounded-lg border bg-card p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring read-only:opacity-70"
      />
      <p id={NOTICE_ID} aria-live="polite" className="text-sm text-amber-800 dark:text-amber-200" data-testid="capture-notice">
        {pasteCut ? CAPTURE_COPY.pasteTruncated(MAX) : null}
        {!pasteCut && nearLimit ? CAPTURE_COPY.nearLimit(formatCount(left)) : null}
      </p>
      <div className="flex items-center justify-between gap-3">
        <span id={COUNTER_ID} className="text-xs text-muted-foreground" data-testid="capture-count">
          {CAPTURE_COPY.counter(formatCount(text.length), MAX)}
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
