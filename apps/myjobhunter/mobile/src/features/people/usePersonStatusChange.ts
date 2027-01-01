import { FOLLOW_UP_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/followUpMessages";
import { useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import { isLatestWrite, revertWrite } from "@myjobhunter/api-client/utils/personWrites";
import { isPersonStatus } from "@myjobhunter/api-client/utils/isPersonStatus";
import { personChangedCurrent } from "@myjobhunter/api-client/utils/personChangedCurrent";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { statusChangedMessage } from "@myjobhunter/api-client/utils/statusChangedMessage";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { useToast } from "@platform/mobile";
import { useState } from "react";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import { personWriteFailure } from "../../lib/personWriteFailure";
import type { PersonStatusChange } from "../../types/PersonStatusChange";
import type { StatusChangeResult } from "../../types/StatusChangeResult";
import type { UndoHandle } from "../../types/UndoHandle";
import type { UndoResult } from "../../types/UndoResult";

/**
 * Saves a new outreach status, says who it was for, and offers Undo, which puts the status and the
 * follow-up date back as they were. The change is sent on the version of the person passed in, and Undo on the version
 * the change returned, so neither is saved over a change made since on another device. Lives on the screen, not the card: on a filtered list the card leaves.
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

  /**
   * Puts the old values back. `fromSheet`: the drafting sheet shows the outcome itself (a toast would be behind it), so no
   * "putting it back" or failure toast; a success still replaces the toast that offered Undo, so it can't be pressed again.
   */
  async function undo(before: Person, status: PersonStatus, name: string, change: { requestId: string; version: string }, fromSheet: boolean): Promise<UndoResult> {
    const changeRequestId = change.requestId;
    const tell = (message: string, tone?: "error") => {
      if (!fromSheet) showToast(PHONE_PEOPLE_MESSAGES.named(name, message), tone);
    };
    // Anything saved for this person since this change, on any screen, would be overwritten by putting the old values back.
    if (!isLatestWrite(before.id, changeRequestId)) {
      tell(PHONE_PEOPLE_MESSAGES.undoBlocked, "error");
      return { undone: false, failure: PHONE_PEOPLE_MESSAGES.undoBlocked, gone: false, current: null };
    }
    // The Undo toast closes on tap, so the undo can't be fired twice.
    tell(PHONE_PEOPLE_MESSAGES.undoing);
    let result: UndoResult = { undone: false, failure: null, gone: false, current: null };
    await whileSaving(before.id, async () => {
      // On the version the change returned: anything saved since, on another device too, is refused rather than put back over.
      const request = updatePerson({ id: before.id, patch: { status, next_follow_up_on: before.next_follow_up_on }, expectedUpdatedAt: change.version });
      try {
        const saved = await request.unwrap();
        showToast(PHONE_PEOPLE_MESSAGES.named(name, PHONE_PEOPLE_MESSAGES.undone));
        result = { undone: true, person: saved };
      } catch (error) {
        // Nothing was put back, so the change is still the latest and can be undone again; not once it has been changed elsewhere.
        const current = personChangedCurrent(error);
        if (current === null) revertWrite(before.id, request.requestId, changeRequestId);
        const message = personWriteFailure(error, PHONE_PEOPLE_MESSAGES.couldntUndo);
        if (message) tell(message, "error");
        result = { undone: false, failure: message, gone: isNotFound(error), current };
      }
    });
    return result;
  }

  async function change(person: Person, status: PersonStatus, reportFailure = true): Promise<StatusChangeResult> {
    const name = personDisplayName(person);
    let result: StatusChangeResult = { saved: false, failure: null, gone: false, current: null };
    await whileSaving(person.id, async () => {
      try {
        const request = updatePerson({ id: person.id, patch: { status }, expectedUpdatedAt: person.updated_at });
        const saved = await request.unwrap();
        const made = { requestId: request.requestId, version: saved.updated_at };
        // An unknown old status can't be put back, so it gets no Undo.
        const before = person.status;
        const action = isPersonStatus(before)
          ? { label: PHONE_PEOPLE_MESSAGES.undo, accessibilityHint: PHONE_PEOPLE_MESSAGES.undoHint, onPress: () => void undo(person, before, name, made, false) }
          : undefined;
        showToast(PHONE_PEOPLE_MESSAGES.named(name, statusChangedMessage(saved)), "success", action);
        const handle: UndoHandle | null = isPersonStatus(before)
          ? { personId: person.id, requestId: request.requestId, run: () => undo(person, before, name, made, true) }
          : null;
        result = { saved: true, person: saved, undo: handle };
      } catch (error) {
        const message = personWriteFailure(error, MESSAGES.statusFailed);
        if (message && reportFailure) showToast(PHONE_PEOPLE_MESSAGES.named(name, message), "error");
        result = { saved: false, failure: message, gone: isNotFound(error), current: personChangedCurrent(error) };
      }
    });
    return result;
  }

  return { isSaving: (id) => savingIds.includes(id), change };
}
