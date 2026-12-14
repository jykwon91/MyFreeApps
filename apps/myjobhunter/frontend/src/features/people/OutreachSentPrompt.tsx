import { extractErrorMessage, LoadingButton, showError, showSuccess } from "@platform/ui";
import { FOLLOW_UP_MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import { statusChangedMessage } from "@myjobhunter/api-client/utils/statusChangedMessage";
import type { OutreachSentPromptProps } from "@/types/people/outreach-sent-prompt-props";

/** Shown after copying. The app can't know whether it was sent, so the user says so. */
export default function OutreachSentPrompt({ personId, status, onMarked }: OutreachSentPromptProps) {
  const [updatePerson, { isLoading }] = useUpdatePersonMutation();

  async function mark(): Promise<void> {
    try {
      const person = await updatePerson({ id: personId, patch: { status } }).unwrap();
      showSuccess(statusChangedMessage(person));
      onMarked();
    } catch (err) {
      showError(`${FOLLOW_UP_MESSAGES.statusFailed}: ${extractErrorMessage(err)}`);
    }
  }

  return (
    <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 p-3">
      <p className="text-sm">{MESSAGES.sentQuestion}</p>
      <LoadingButton
        type="button"
        variant="secondary"
        isLoading={isLoading}
        loadingText={FOLLOW_UP_MESSAGES.saving}
        onClick={() => void mark()}
        className="min-h-[44px]"
      >
        {status === "requested" ? MESSAGES.markRequested : MESSAGES.markMessaged}
      </LoadingButton>
    </div>
  );
}
