import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import { isLatestWrite } from "@myjobhunter/api-client/utils/personWrites";
import { isPersonStatus } from "@myjobhunter/api-client/utils/isPersonStatus";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { statusChangedMessage } from "@myjobhunter/api-client/utils/statusChangedMessage";
import { useToast } from "@platform/mobile";
import { useState } from "react";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import { writeFailure } from "../../lib/writeFailure";
import type { PersonStatusChange } from "../../types/PersonStatusChange";
import type { StatusChangeResult } from "../../types/StatusChangeResult";

/**
 * Saves a new outreach status, says who it was for, and offers Undo, which puts the status and the
 * follow-up date back as they were. Lives on the screen, not the card: on a filtered list the card leaves.
 * Several people can be saving at once, and an Undo counts as a save, so each card's buttons wait for its own.
 */
export function usePersonStatusChange(): PersonStatusChange {
  const { showToast } = useToast();
  const [updatePerson] = useUpdatePersonMutation();
  const [savingIds, setSavingIds] = useState<readonly string[]>([]);

  // One entry per save in flight, so the first of two saves to finish doesn't free a card the second still holds.
  async function whileSaving(id: string, save: () => Promise<void>): Promise<void> {
    setSavingIds((current) => [...current, id]);
    try {
      await save();
    } finally {
      setSavingIds((current) => {
        const at = current.indexOf(id);
        return at < 0 ? current : [...current.slice(0, at), ...current.slice(at + 1)];
      });
    }
  }

  async function undo(before: Person, status: PersonStatus, name: string, changeRequestId: string): Promise<void> {
    // Anything saved for this person since this change, on any screen, would be overwritten by putting the old values back.
    if (!isLatestWrite(before.id, changeRequestId)) {
      showToast(PHONE_PEOPLE_MESSAGES.named(name, PHONE_PEOPLE_MESSAGES.undoBlocked), "error");
      return;
    }
    // The Undo toast closes on tap, so the undo can't be fired twice.
    showToast(PHONE_PEOPLE_MESSAGES.undoing);
    await whileSaving(before.id, async () => {
      try {
        await updatePerson({ id: before.id, patch: { status, next_follow_up_on: before.next_follow_up_on } }).unwrap();
        showToast(PHONE_PEOPLE_MESSAGES.named(name, PHONE_PEOPLE_MESSAGES.undone));
      } catch (error) {
        const message = writeFailure(error, PHONE_PEOPLE_MESSAGES.couldntUndo, PHONE_PEOPLE_MESSAGES.gonePerson);
        if (message) showToast(PHONE_PEOPLE_MESSAGES.named(name, message), "error");
      }
    });
  }

  async function change(person: Person, status: PersonStatus, reportFailure = true): Promise<StatusChangeResult> {
    const name = personDisplayName(person);
    let result: StatusChangeResult = { saved: false, failure: null };
    await whileSaving(person.id, async () => {
      try {
        const request = updatePerson({ id: person.id, patch: { status } });
        const saved = await request.unwrap();
        // An unknown old status can't be put back, so it gets no Undo.
        const before = person.status;
        const action = isPersonStatus(before)
          ? { label: PHONE_PEOPLE_MESSAGES.undo, accessibilityHint: PHONE_PEOPLE_MESSAGES.undoHint, onPress: () => void undo(person, before, name, request.requestId) }
          : undefined;
        showToast(PHONE_PEOPLE_MESSAGES.named(name, statusChangedMessage(saved)), "success", action);
        result = { saved: true };
      } catch (error) {
        const message = writeFailure(error, MESSAGES.statusFailed, PHONE_PEOPLE_MESSAGES.gonePerson);
        if (message && reportFailure) showToast(PHONE_PEOPLE_MESSAGES.named(name, message), "error");
        result = { saved: false, failure: message };
      }
    });
    return result;
  }

  return { isSaving: (id) => savingIds.includes(id), change };
}
