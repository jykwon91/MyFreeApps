import { useId, useState, type FormEvent } from "react";
import { CalendarDays } from "lucide-react";
import { extractErrorMessage, LoadingButton, showError, showSuccess } from "@platform/ui";
import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { PERSON_MESSAGES } from "@myjobhunter/api-client/constants/personMessages";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import { formatCalendarDate } from "@myjobhunter/api-client/utils/formatCalendarDate";
import { personChangedCurrent } from "@myjobhunter/api-client/utils/personChangedCurrent";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonOutreachProps } from "@/types/people/person-outreach-props";

/** When to follow up: the day, "Due" in red once it arrives, and a date field to change or clear it. */
export default function PersonFollowUp({ person }: PersonOutreachProps) {
  const [updatePerson, { isLoading }] = useUpdatePersonMutation();
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState<"save" | "clear">("save");
  // The person as the open editor started from them: a change made elsewhere since is refused, not saved over.
  const [base, setBase] = useState<Pick<Person, "updated_at" | "next_follow_up_on">>(person);
  const inputId = useId();
  const day = person.next_follow_up_on;
  const shown = day === null ? MESSAGES.setFollowUp : MESSAGES.followUpOn(formatCalendarDate(day));

  function open(): void {
    setDraft(day ?? "");
    setBase(person);
    setIsEditing(true);
  }

  async function save(next: string | null): Promise<void> {
    setSending(next === null ? "clear" : "save");
    try {
      await updatePerson({ id: person.id, patch: { next_follow_up_on: next }, expectedUpdatedAt: base.updated_at }).unwrap();
      showSuccess(next === null ? MESSAGES.dateCleared : MESSAGES.dateSaved);
      setIsEditing(false);
    } catch (err) {
      const current = personChangedCurrent(err);
      if (current !== null) {
        // A date changed elsewhere shows as it is now, to review; otherwise the one picked stays. Saved again on this version.
        if (current.next_follow_up_on !== base.next_follow_up_on) setDraft(current.next_follow_up_on ?? "");
        setBase(current);
        showError(PERSON_MESSAGES.changedElsewhere);
        return;
      }
      showError(`${MESSAGES.dateFailed}: ${extractErrorMessage(err)}`);
    }
  }

  function handleSubmit(event: FormEvent): void {
    event.preventDefault();
    if (draft !== "") void save(draft);
  }

  if (!isEditing) {
    return (
      <button
        type="button"
        onClick={open}
        aria-label={MESSAGES.followUpLabel(personDisplayName(person), day === null ? MESSAGES.notSet : formatCalendarDate(day))}
        className={`inline-flex items-center gap-1 min-h-[44px] rounded-md px-2 text-xs hover:bg-muted ${
          person.follow_up_due ? "text-destructive font-medium" : "text-muted-foreground"
        }`}
      >
        <CalendarDays size={14} aria-hidden="true" />
        {person.follow_up_due ? <span className="font-semibold">{MESSAGES.due}</span> : null}
        <span>{shown}</span>
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex w-full flex-wrap items-end gap-2 py-1">
      <div className="flex flex-col gap-1">
        <label htmlFor={inputId} className="text-xs text-muted-foreground">
          {MESSAGES.dateLabel}
        </label>
        <input
          id={inputId}
          type="date"
          required
          autoFocus
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          disabled={isLoading}
          className="min-h-[44px] rounded-md border bg-background px-3 text-sm"
        />
      </div>
      <LoadingButton type="submit" size="sm" isLoading={isLoading && sending === "save"} loadingText={MESSAGES.saving} disabled={isLoading} className="min-h-[44px]">
        {MESSAGES.save}
      </LoadingButton>
      {day !== null ? (
        <LoadingButton
          type="button"
          variant="secondary"
          size="sm"
          isLoading={isLoading && sending === "clear"}
          loadingText={MESSAGES.saving}
          disabled={isLoading}
          onClick={() => void save(null)}
          className="min-h-[44px]"
        >
          {MESSAGES.clear}
        </LoadingButton>
      ) : null}
      <LoadingButton type="button" variant="ghost" size="sm" disabled={isLoading} onClick={() => setIsEditing(false)} className="min-h-[44px]">
        {MESSAGES.cancel}
      </LoadingButton>
    </form>
  );
}
