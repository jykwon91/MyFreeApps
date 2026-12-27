import { useRef, useState } from "react";
import { extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { useDraftPersonMessageMutation, useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import type { PersonStatus } from "@myjobhunter/api-client/types/person/person-status";
import type { PersonUpdateRequest } from "@myjobhunter/api-client/types/person/person-update-request";
import { isOutreachDraftTooLong } from "@myjobhunter/api-client/utils/isOutreachDraftTooLong";
import { outreachDraftPatch } from "@myjobhunter/api-client/utils/outreachDraftPatch";
import { outreachDraftTexts } from "@myjobhunter/api-client/utils/outreachDraftTexts";
import { personChangedCurrent } from "@myjobhunter/api-client/utils/personChangedCurrent";
import { personChangedMessage } from "@myjobhunter/api-client/utils/personChangedMessage";
import { rebasedEdits } from "@myjobhunter/api-client/utils/rebasedEdits";
import { rateLimitedMessage } from "@myjobhunter/api-client/utils/rateLimitedMessage";

/**
 * Both of a person's messages as they're being edited. Saves, drafts and marking sent run one at a time, so a
 * late save of old text can't land on top of a new draft. Each save sends the version the texts on screen are based
 * on. Every answer, a refusal's included, is the person as the server has them: a message changed elsewhere shows as
 * it is now, to review, so the version moves on only with the texts it holds.
 */
export function useOutreachDrafts(person: Person) {
  const [updatePerson, { isLoading: isSaving }] = useUpdatePersonMutation();
  const [draftMessage] = useDraftPersonMessageMutation();
  const [texts, setTexts] = useState<Record<OutreachDraftKind, string>>(() => outreachDraftTexts(person));
  const [writing, setWriting] = useState<OutreachDraftKind | null>(null);
  const saved = useRef({ ...texts });
  const version = useRef(person.updated_at);
  const queue = useRef<Promise<void>>(Promise.resolve());

  /** Takes the person as the server has them: what this dialog sent counts as its own, any other change as made elsewhere. */
  function adopt(server: Person, sent: Partial<Record<OutreachDraftKind, string>>): void {
    const base = { ...saved.current, ...sent };
    const theirs = outreachDraftTexts(server);
    setTexts((typed) => rebasedEdits(typed, base, theirs));
    saved.current = theirs;
    version.current = server.updated_at;
  }

  /** Sends a change on the version the dialog is on; the answer, or a refusal's current person, is adopted. */
  async function send(patch: PersonUpdateRequest, sent: Partial<Record<OutreachDraftKind, string>>): Promise<Person> {
    try {
      const result = await updatePerson({ id: person.id, patch, expectedUpdatedAt: version.current }).unwrap();
      adopt(result, sent);
      return result;
    } catch (err) {
      const current = personChangedCurrent(err);
      if (current !== null) adopt(current, {});
      throw err;
    }
  }

  /** Runs after everything queued before it; the queue goes on whether it succeeds or fails. */
  function enqueue<T>(work: () => Promise<T>): Promise<T> {
    const done = queue.current.then(work);
    queue.current = done.then(
      () => undefined,
      () => undefined,
    );
    return done;
  }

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
    void enqueue(async () => {
      if (text === saved.current[kind]) return;
      try {
        await send(outreachDraftPatch(kind, text), { [kind]: text });
      } catch (err) {
        showError(personChangedMessage(err) ?? `${MESSAGES.saveFailed}: ${extractErrorMessage(err)}`);
      }
    });
  }

  /** Marks the message sent, after any save still waiting: resolves with the saved person, rejects with the failure. */
  function markSent(status: PersonStatus): Promise<Person> {
    return enqueue(() => send({ status }, {}));
  }

  /** Has Claude write a message, after any save still waiting; saves queued meanwhile wait for its answer. */
  async function write(kind: OutreachDraftKind): Promise<void> {
    setWriting(kind);
    await enqueue(async () => {
      try {
        const request = { kind, application_id: person.application_id ?? undefined };
        const draft = await draftMessage({ id: person.id, request }).unwrap();
        adopt(draft.person, {});
        setText(kind, draft.text);
        showSuccess(MESSAGES.drafted);
      } catch (err) {
        showError(rateLimitedMessage(err, "outreachDraft") ?? `${MESSAGES.draftFailed}: ${extractErrorMessage(err)}`);
      }
    });
    setWriting(null);
  }

  return { texts, setText, isTooLong, save, markSent, write, writing, isSaving };
}
