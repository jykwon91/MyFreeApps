import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import { personChangedCurrent } from "@myjobhunter/api-client/utils/personChangedCurrent";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { FormSheet, useToast } from "@platform/mobile";
import { useState } from "react";
import DateField from "../../components/forms/DateField";
import SheetButtons from "../../components/forms/SheetButtons";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import { personWriteFailure } from "../../lib/personWriteFailure";
import type { FollowUpSheetProps } from "../../types/FollowUpSheetProps";

/**
 * Picks or clears the day to follow up with someone. Nothing is sent until Save, and it is sent on the version the sheet
 * opened on: changed elsewhere since, it is refused, and a day changed there shows as it is now, to review and save again.
 */
export default function FollowUpSheet({ person: opened, onClose }: FollowUpSheetProps) {
  const { showToast } = useToast();
  const [updatePerson, { isLoading }] = useUpdatePersonMutation();
  const [person, setPerson] = useState(opened);
  const saved = person.next_follow_up_on ?? "";
  const [day, setDay] = useState(saved);
  const [failure, setFailure] = useState<string | null>(null);

  async function save(): Promise<void> {
    if (day === saved) {
      onClose();
      return;
    }
    setFailure(null);
    try {
      await updatePerson({ id: person.id, patch: { next_follow_up_on: day || null }, expectedUpdatedAt: person.updated_at }).unwrap();
      showToast(PHONE_PEOPLE_MESSAGES.named(personDisplayName(person), day ? MESSAGES.dateSaved : MESSAGES.dateCleared));
      onClose();
    } catch (error) {
      const current = personChangedCurrent(error);
      if (current !== null) {
        // A day changed elsewhere shows as it is now, to review; otherwise the one picked stays. Saved again on this version.
        if (current.next_follow_up_on !== person.next_follow_up_on) setDay(current.next_follow_up_on ?? "");
        setPerson(current);
      }
      setFailure(personWriteFailure(error, MESSAGES.dateFailed));
    }
  }

  return (
    <FormSheet failure={failure} hasUnsavedChanges={day !== saved} isBusy={isLoading} isOpen onRequestClose={onClose} title={personDisplayName(person)}>
      <DateField disabled={isLoading} label={MESSAGES.dateLabel} onChange={setDay} value={day} />
      <SheetButtons cancelLabel={MESSAGES.cancel} isSubmitting={isLoading} onSubmit={save} submitLabel={MESSAGES.save} submittingLabel={MESSAGES.saving} />
    </FormSheet>
  );
}
