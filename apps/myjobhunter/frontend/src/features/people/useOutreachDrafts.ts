import { useRef, useState } from "react";
import { extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { useDraftPersonMessageMutation, useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { isOutreachDraftTooLong } from "@myjobhunter/api-client/utils/isOutreachDraftTooLong";
import { outreachDraftPatch } from "@myjobhunter/api-client/utils/outreachDraftPatch";
import { outreachDraftTexts } from "@myjobhunter/api-client/utils/outreachDraftTexts";
import { rateLimitedMessage } from "@myjobhunter/api-client/utils/rateLimitedMessage";

/**
 * Both of a person's messages as they're being edited. Saves and drafts run one at a time, so a
 * late save of old text can't land on top of a new draft.
 */
export function useOutreachDrafts(person: Person) {
  const [updatePerson, { isLoading: isSaving }] = useUpdatePersonMutation();
  const [draftMessage] = useDraftPersonMessageMutation();
  const [texts, setTexts] = useState<Record<OutreachDraftKind, string>>(() => outreachDraftTexts(person));
  const [writing, setWriting] = useState<OutreachDraftKind | null>(null);
  const saved = useRef({ ...texts });
  const queue = useRef<Promise<void>>(Promise.resolve());

  function setText(kind: OutreachDraftKind, text: string): void {
    setTexts((current) => ({ ...current, [kind]: text }));
  }

  function isTooLong(kind: OutreachDraftKind): boolean {
    return isOutreachDraftTooLong(kind, texts[kind]);
  }

  /** Saves an edit. An over-long note stays on screen, unsaved, with the counter saying why. */
  function save(kind: OutreachDraftKind): void {
    const text = texts[kind];
    if (isTooLong(kind)) return;
    queue.current = queue.current.then(async () => {
      if (text === saved.current[kind]) return;
      try {
        await updatePerson({ id: person.id, patch: outreachDraftPatch(kind, text) }).unwrap();
        saved.current[kind] = text;
      } catch (err) {
        showError(`${MESSAGES.saveFailed}: ${extractErrorMessage(err)}`);
      }
    });
  }

  async function write(kind: OutreachDraftKind): Promise<void> {
    setWriting(kind);
    try {
      await queue.current;
      const request = { kind, application_id: person.application_id ?? undefined };
      const draft = await draftMessage({ id: person.id, request }).unwrap();
      saved.current[kind] = draft.text;
      setText(kind, draft.text);
      showSuccess(MESSAGES.drafted);
    } catch (err) {
      showError(rateLimitedMessage(err, "outreachDraft") ?? `${MESSAGES.draftFailed}: ${extractErrorMessage(err)}`);
    } finally {
      setWriting(null);
    }
  }

  return { texts, setText, isTooLong, save, write, writing, isSaving };
}
