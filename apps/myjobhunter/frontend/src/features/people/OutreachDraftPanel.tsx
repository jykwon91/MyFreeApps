import { useId } from "react";
import { Copy, ExternalLink, Sparkles } from "lucide-react";
import { textLength } from "@platform/core/utils/textLength";
import { LoadingButton } from "@platform/ui";
import { CONNECTION_NOTE_MAX_LENGTH, FOLLOW_UP_TARGET_LENGTH } from "@myjobhunter/api-client/constants/outreachDraftLimits";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import AiNotEnabledNotice from "@/components/AiNotEnabledNotice";
import type { OutreachDraftPanelProps } from "@/types/people/outreach-draft-panel-props";

/** One message: the text, how much of its length is used, and the ways to get it out of the app. */
export default function OutreachDraftPanel({
  kind, text, isTooLong, isWriting, isBusy, isSaving, canWrite, profileUrl, onChange, onBlur, onWrite, onCopy,
}: OutreachDraftPanelProps) {
  const id = useId();
  const isNote = kind === "connection_note";
  const max = isNote ? CONNECTION_NOTE_MAX_LENGTH : FOLLOW_UP_TARGET_LENGTH;
  const cannotCopy = text.trim() === "" || isTooLong || isWriting;
  let help: string | null = isNote ? null : MESSAGES.followUpAim(max);
  if (isTooLong) help = MESSAGES.noteTooLong;

  return (
    <div className="space-y-2">
      <label htmlFor={id} className="block text-sm font-medium">
        {isNote ? MESSAGES.noteLabel : MESSAGES.followUpLabel}
      </label>
      <textarea
        id={id}
        rows={isNote ? 6 : 8}
        value={text}
        onChange={(event) => onChange(event.target.value)}
        onBlur={onBlur}
        readOnly={isWriting}
        aria-busy={isWriting}
        aria-invalid={isTooLong}
        aria-describedby={`${id}-count`}
        placeholder={isNote ? MESSAGES.notePlaceholder : MESSAGES.followUpPlaceholder}
        className="w-full resize-y rounded-md border bg-background px-3 py-2 text-sm aria-[invalid=true]:border-destructive read-only:opacity-60"
      />
      <div id={`${id}-count`} className="flex flex-wrap justify-between gap-x-3 text-xs">
        <span className={isTooLong ? "text-destructive" : "text-muted-foreground"}>{help}</span>
        {isSaving ? <span className="text-muted-foreground">{MESSAGES.saving}</span> : null}
        <span className={`ml-auto tabular-nums ${isTooLong ? "font-semibold text-destructive" : "text-muted-foreground"}`}>
          {MESSAGES.counter(textLength(text), max)}
        </span>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {canWrite ? (
          <LoadingButton
            type="button"
            variant="secondary"
            isLoading={isWriting}
            loadingText={MESSAGES.writing}
            disabled={isBusy}
            onClick={onWrite}
            className="min-h-[44px] mr-auto"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles size={14} aria-hidden="true" />
              {text === "" ? MESSAGES.write : MESSAGES.regenerate}
            </span>
          </LoadingButton>
        ) : (
          <span className="mr-auto self-center"><AiNotEnabledNotice /></span>
        )}
        <LoadingButton type="button" variant="secondary" isLoading={false} disabled={cannotCopy} onClick={() => onCopy(false)} className="min-h-[44px]">
          <span className="inline-flex items-center gap-1.5">
            <Copy size={14} aria-hidden="true" />
            {MESSAGES.copy}
          </span>
        </LoadingButton>
        {profileUrl ? (
          <LoadingButton type="button" isLoading={false} disabled={cannotCopy} onClick={() => onCopy(true)} className="min-h-[44px]">
            <span className="inline-flex items-center gap-1.5">
              <ExternalLink size={14} aria-hidden="true" />
              {MESSAGES.copyAndOpen}
            </span>
          </LoadingButton>
        ) : null}
      </div>
    </div>
  );
}
