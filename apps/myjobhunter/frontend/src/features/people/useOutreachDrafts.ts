import { useRef, useState } from "react";
import { textLength } from "@platform/core/utils/textLength";
import { extractErrorMessage, showError, showSuccess } from "@platform/ui";
import { CONNECTION_NOTE_MAX_LENGTH } from "@myjobhunter/api-client/constants/outreachDraftLimits";
import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { useDraftPersonMessageMutation, useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";
import type { Person } from "@myjobhunter/api-client/types/person/person";
import { rateLimitedMessage } from "@myjobhunter/api-client/utils/rateLimitedMessage";

const FIELD_BY_KIND = { connection_note: "connection_note", follow_up: "follow_up_message" } as const;

/**
 * Both of a person's messages as they're being edited. Saves and drafts run one at a time, so a
 * late save of old text can't land on top of a new draft.
 */
export function useOutreachDrafts(person: Person) {
  const [updatePerson, { isLoading: isSaving }] = useUpdatePersonMutation();
  const [draftMessage] = useDraftPersonMessageMutation();
  const [texts, setTexts] = useState<Record<OutreachDraftKind, string>>({
    connection_note: person.connection_note ?? "",
    follow_up: person.follow_up_message ?? "",
  });
  const [writing, setWriting] = useState<OutreachDraftKind | null>(null);
  const saved = useRef({ ...texts });
  const queue = useRef<Promise<void>>(Promise.resolve());

  function setText(kind: OutreachDraftKind, text: string): void {
    setTexts((current) => ({ ...current, [kind]: text }));
  }

  function isTooLong(kind: OutreachDraftKind): boolean {
    return kind === "connection_note" && textLength(texts[kind]) > CONNECTION_NOTE_MAX_LENGTH;
  }

  /** Saves an edit. An over-long note stays on screen, unsaved, with the counter saying why. */
  function save(kind: OutreachDraftKind): void {
    const text = texts[kind];
    if (isTooLong(kind)) return;
    queue.current = queue.current.then(async () => {
      if (text === saved.current[kind]) return;
      try {
        await updatePerson({ id: person.id, patch: { [FIELD_BY_KIND[kind]]: text } }).unwrap();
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
