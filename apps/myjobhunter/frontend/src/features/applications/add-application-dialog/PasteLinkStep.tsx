/**
 * PasteLinkStep — step-1 URL-paste panel (the default input mode).
 *
 * Behaviour:
 * - Autofocuses on mount so the operator can paste immediately.
 * - Paste-and-go: pasting a complete https?:// URL fires the extract
 *   without a button click.
 * - Enter key on a non-empty field also fires.
 * - Reading a link needs AI: without it the field stays typeable, nothing is read, and the
 *   notice says why (as PasteTextStep does).
 * - Two escape links lead to the text-paste and manual-entry panels.
 */
import { useEffect, useRef } from "react";
import { JOB_URL_MAX_LENGTH } from "@myjobhunter/api-client/constants/addApplicationForm";
import { characterCounter } from "@platform/core/utils/characterCounter";
import { FieldFeedback, fieldFeedbackAria, LoadingButton } from "@platform/ui";
import AiNotEnabledNotice from "@/components/AiNotEnabledNotice";
import { useAiEnabled } from "@/hooks/useAiEnabled";
import type { DialogInputMode } from "../useAddApplicationDialogState";

interface PasteLinkStepProps {
  urlValue: string;
  /** Why the link is too long to read; it is not sent while set. */
  problem: string | null;
  onUrlChange: (next: string) => void;
  onUrlPaste: (e: React.ClipboardEvent<HTMLInputElement>) => void;
  onUrlSubmit: () => void;
  onSetInputMode: (mode: DialogInputMode) => void;
}

export default function PasteLinkStep({
  urlValue,
  problem,
  onUrlChange,
  onUrlPaste,
  onUrlSubmit,
  onSetInputMode,
}: PasteLinkStepProps) {
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const aiEnabled = useAiEnabled();
  const canSubmit = aiEnabled && urlValue.trim().length > 0 && !problem;
  const feedback = {
    id: "add-app-url",
    error: problem ?? undefined,
    counter: characterCounter(urlValue.trim(), JOB_URL_MAX_LENGTH),
  };

  return (
    <div className="space-y-3">
      <label htmlFor="add-app-url" className="block text-sm font-medium">
        Job posting URL — paste to auto-fill
      </label>
      <input
        id="add-app-url"
        ref={inputRef}
        type="url"
        value={urlValue}
        onChange={(e) => onUrlChange(e.target.value)}
        onPaste={aiEnabled ? onUrlPaste : undefined}
        onKeyDown={(e) => {
          if (e.key === "Enter" && canSubmit) {
            e.preventDefault();
            onUrlSubmit();
          }
        }}
        placeholder="https://jobs.example.com/posting/abc"
        aria-label="Job posting URL"
        {...fieldFeedbackAria(feedback)}
        className="w-full border rounded-md px-3 py-2 text-sm bg-background"
      />
      <FieldFeedback {...feedback} />
      {!aiEnabled && <AiNotEnabledNotice />}
      <div className="flex justify-end">
        <LoadingButton
          type="button"
          isLoading={false}
          loadingText="Reading…"
          disabled={!canSubmit}
          onClick={onUrlSubmit}
        >
          Auto-fill
        </LoadingButton>
      </div>
      <div className="flex flex-col gap-1 pt-2 border-t">
        <button
          type="button"
          onClick={() => onSetInputMode("text")}
          className="text-xs underline text-muted-foreground hover:text-foreground self-start"
        >
          No URL? Paste the description text instead.
        </button>
        <button
          type="button"
          onClick={() => onSetInputMode("company-name")}
          className="text-xs underline text-muted-foreground hover:text-foreground self-start"
        >
          Adding manually? Type a company name.
        </button>
      </div>
    </div>
  );
}
