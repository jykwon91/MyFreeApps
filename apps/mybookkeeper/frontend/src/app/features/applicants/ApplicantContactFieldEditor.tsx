import { useId, useState } from "react";
import type { ContactFieldMessages } from "@mybookkeeper/api-client/types/applicant/contact-field-messages";
import { httpStatus } from "@mybookkeeper/api-client/utils/httpStatus";
import { contactFieldError } from "@mybookkeeper/api-client/utils/contactFieldError";
import { Button, LoadingButton } from "@platform/ui";
import { useToast } from "@/shared/hooks/useToast";
import { getApiErrorDetail } from "@/shared/lib/api-error-detail";

export interface ApplicantContactFieldEditorProps {
  value: string | null;
  canWrite: boolean;
  messages: ContactFieldMessages;
  inputType: "email" | "tel";
  /** The link the saved value opens (`mailto:`, `tel:`). */
  href: (value: string) => string;
  isSaving: boolean;
  /** Saves `next` (null removes it) and resolves to the stored value; rejects with the request's error. */
  onSave: (next: string | null) => Promise<string | null>;
  "data-testid": string;
}

/**
 * One of the tenant's contact details, with a way to add, change or remove it.
 * Shown inside the revealed Sensitive section, so the value is only on screen
 * once the host has asked for it.
 */
export default function ApplicantContactFieldEditor({
  value,
  canWrite,
  messages,
  inputType,
  href,
  isSaving,
  onSave,
  "data-testid": testId,
}: ApplicantContactFieldEditorProps) {
  const inputId = useId();
  const { showError, showSuccess } = useToast();
  // The revealed details aren't refetched after a save, so track what's saved here.
  const [saved, setSaved] = useState(value);
  const [draft, setDraft] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function save(next: string | null) {
    setError(null);
    try {
      const stored = await onSave(next);
      setSaved(stored);
      setDraft(null);
      showSuccess(stored ? messages.saved : messages.removed);
    } catch (err: unknown) {
      const onField = contactFieldError(httpStatus(err), messages);
      if (onField) {
        setError(onField);
      } else {
        showError(getApiErrorDetail(err, messages.failed));
      }
    }
  }

  function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = (draft ?? "").trim();
    void save(trimmed || null);
  }

  if (draft !== null) {
    return (
      <div>
        <label htmlFor={inputId} className="text-xs text-muted-foreground block">
          {messages.label}
        </label>
        <form onSubmit={handleSubmit} className="mt-0.5 flex flex-wrap items-center gap-2">
          <input
            id={inputId}
            type={inputType}
            autoComplete="off"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            disabled={isSaving}
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? `${inputId}-error` : undefined}
            className="rounded border bg-background px-2 py-1 text-sm min-h-[44px] flex-1 min-w-[12rem] disabled:opacity-50"
          />
          <LoadingButton type="submit" size="sm" isLoading={isSaving} loadingText={messages.saving}>
            {messages.save}
          </LoadingButton>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            disabled={isSaving}
            onClick={() => {
              setDraft(null);
              setError(null);
            }}
          >
            {messages.cancel}
          </Button>
        </form>
        {error ? (
          <p id={`${inputId}-error`} role="alert" className="mt-1 text-xs text-destructive">
            {error}
          </p>
        ) : null}
      </div>
    );
  }

  return (
    <div>
      <dt className="text-xs text-muted-foreground">{messages.label}</dt>
      <dd data-testid={testId} className="flex flex-wrap items-center gap-x-2">
        {saved ? (
          <a href={href(saved)} className="text-primary hover:underline">
            {saved}
          </a>
        ) : (
          "—"
        )}
        {canWrite ? (
          <button
            type="button"
            onClick={() => setDraft(saved ?? "")}
            className="text-sm text-primary hover:underline min-h-[44px] px-1"
          >
            {saved ? messages.change : messages.add}
          </button>
        ) : null}
      </dd>
    </div>
  );
}
