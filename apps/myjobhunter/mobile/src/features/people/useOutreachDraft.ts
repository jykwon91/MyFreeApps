import { OUTREACH_DRAFT_MESSAGES as MESSAGES } from "@myjobhunter/api-client/constants/outreachDraftMessages";
import { useDraftPersonMessageMutation, useUpdatePersonMutation } from "@myjobhunter/api-client/store/peopleApi";
import type { OutreachDraftKind } from "@myjobhunter/api-client/types/person/outreach-draft-kind";
import { defaultOutreachDraftKind } from "@myjobhunter/api-client/utils/defaultOutreachDraftKind";
import { isAiEnabled } from "@myjobhunter/api-client/utils/isAiEnabled";
import { isOutreachDraftTooLong } from "@myjobhunter/api-client/utils/isOutreachDraftTooLong";
import { outreachDraftPatch } from "@myjobhunter/api-client/utils/outreachDraftPatch";
import { outreachDraftTexts } from "@myjobhunter/api-client/utils/outreachDraftTexts";
import { draftCacheKey, draftKind, isFailureUnshown, markFailureShown } from "@myjobhunter/api-client/utils/personDrafts";
import { outreachSentStatus } from "@myjobhunter/api-client/utils/outreachSentStatus";
import { personDisplayName } from "@myjobhunter/api-client/utils/personDisplayName";
import { personProfileUrl } from "@myjobhunter/api-client/utils/personLinkUrls";
import { useGetCurrentUserQuery } from "@platform/core/store/userApi";
import { isNotFound } from "@platform/core/utils/isNotFound";
import { confirmDiscard, copyText, LINK_MESSAGES, useOpenLink } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { OUTREACH_DRAFT_KINDS } from "../../constants/outreachDraftKinds";
import { PHONE_DRAFT_MESSAGES, REPLACE_EDIT_COPY } from "../../constants/outreachDraft";
import { PHONE_PEOPLE_MESSAGES } from "../../constants/people";
import { draftFailure } from "../../lib/draftFailure";
import { writeFailure } from "../../lib/writeFailure";
import type { DraftSheetProps } from "../../types/DraftSheetProps";
import type { OutreachDraftControls } from "../../types/OutreachDraftControls";
import type { OutreachNotice } from "../../types/OutreachNotice";
import type { UndoHandle } from "../../types/UndoHandle";
import { useCachedPerson } from "./useCachedPerson";
import { useIsLatestWrite } from "./useIsLatestWrite";

/**
 * Both of one person's messages as they're being edited, and writing, saving, copying and marking them sent.
 *
 * A draft is written by the server for the person whether or not this sheet is still open, so what is being
 * written is read from the one request per person (`fixedCacheKey`), not kept here: closing the sheet and
 * opening it again, for them or for someone else, never shows another person's answer, and a second draft can't
 * start while one is being written. The answer fills this sheet only if it was watching that request.
 * Edits are saved on Copy and on close, and one never saves over a message being written.
 */
export function useOutreachDraft({ person: opened, companyId, onClose, onMarkSent }: DraftSheetProps): OutreachDraftControls {
  // The person as the list behind the screen that opened this sheet has them now, not as they were at the tap.
  const { person, isRemoved } = useCachedPerson(opened, companyId);
  const [updatePerson] = useUpdatePersonMutation();
  const [draftMessage, draft] = useDraftPersonMessageMutation({ fixedCacheKey: draftCacheKey(person.id) });
  const { data: user } = useGetCurrentUserQuery();
  // The message being written, by this sheet or an earlier one for the same person.
  const pendingKind = draft.isLoading ? draftKind(person.id, draft.requestId) : null;
  const openLink = useOpenLink();
  // Seeded from the cached list, which is ahead of the card this sheet was opened from while a reload is running.
  const [texts, setTexts] = useState(() => outreachDraftTexts(person));
  const [saved, setSaved] = useState(texts);
  // Opened while a message is still being written, it starts on that one.
  const [kind, setKind] = useState<OutreachDraftKind>(() => pendingKind ?? defaultOutreachDraftKind(person.status));
  const [copied, setCopied] = useState<OutreachDraftKind | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [isMarking, setIsMarking] = useState(false);
  const [isCopying, setIsCopying] = useState(false);
  const [isUndoing, setIsUndoing] = useState(false);
  // Puts back the status just marked, while the sheet is still open (its toast is behind the sheet and gone in seconds).
  const [undoMark, setUndoMark] = useState<UndoHandle | null>(null);
  const isMarkLatest = useIsLatestWrite(undoMark);
  // A save that was refused because they're gone (a 404): nothing more can be saved for them.
  const [refusedAsGone, setRefusedAsGone] = useState(false);
  const [notice, setNotice] = useState<OutreachNotice | null>(null);
  // A draft that failed while no sheet was open is said once, by the next sheet.
  const [failure, setFailure] = useState<string | null>(() => (draft.isError && isFailureUnshown(person.id, draft.requestId) ? draftFailure(draft.error) : null));
  const [startedHere, setStartedHere] = useState(false);
  const isMounted = useRef(true);
  // The request this sheet is waiting on, or null: an answer to any other (an earlier visit's) isn't shown.
  const [watched, setWatched] = useState<string | null>(() => (draft.isLoading ? (draft.requestId ?? null) : null));

  const writing = pendingKind;
  // Removed (by the list or by a refused save): nothing can be written, saved or marked, and Close just closes.
  const isGone = isRemoved || refusedAsGone;
  const isBusy = writing !== null || isSaving || isMarking || isCopying || isUndoing || isGone;
  const text = texts[kind];
  const profileUrl = person.linkedin_url ? personProfileUrl(person.linkedin_url) : null;
  const isTooLong = isOutreachDraftTooLong(kind, text);
  const copyBlock = text.trim() === "" ? "empty" : isTooLong ? "tooLong" : null;

  useEffect(() => {
    isMounted.current = true;
    return () => {
      isMounted.current = false;
    };
  }, []);

  useEffect(() => {
    if (draft.isError) markFailureShown(person.id, draft.requestId);
  }, [draft.isError, draft.requestId, person.id]);

  function say(message: string): void {
    setNotice((current) => ({ id: (current?.id ?? 0) + 1, text: message }));
  }

  // The answer to the request being watched lands once, here, as it arrives.
  if (watched !== null && !draft.isLoading && !draft.isUninitialized && draft.requestId === watched) {
    setWatched(null);
    const written = draftKind(person.id, watched);
    if (draft.isSuccess && written !== null) {
      setTexts((current) => ({ ...current, [written]: draft.data.text }));
      setSaved((current) => ({ ...current, [written]: draft.data.text }));
      say(MESSAGES.drafted);
    } else if (draft.isError) {
      setFailure(draftFailure(draft.error));
    }
  }

  function setText(next: string): void {
    setTexts((current) => ({ ...current, [kind]: next }));
  }

  function startWriting(): void {
    setFailure(null);
    setNotice(null);
    setCopied(null);
    // The edit being replaced is gone, so closing before the answer comes has nothing to save over it.
    setTexts((current) => ({ ...current, [kind]: saved[kind] }));
    const request = draftMessage({ id: person.id, request: { kind, application_id: person.application_id ?? undefined } });
    setStartedHere(true);
    setWatched(request.requestId);
  }

  function write(): void {
    if (isBusy) return;
    if (text === saved[kind]) startWriting();
    else confirmDiscard(startWriting, REPLACE_EDIT_COPY);
  }

  /** Saves one message's edit; false, with the reason shown, when it couldn't be. */
  async function save(which: OutreachDraftKind): Promise<boolean> {
    const edited = texts[which];
    if (edited === saved[which]) return true;
    setIsSaving(true);
    setFailure(null);
    try {
      await updatePerson({ id: person.id, patch: outreachDraftPatch(which, edited) }).unwrap();
      if (isMounted.current) setSaved((current) => ({ ...current, [which]: edited }));
      return true;
    } catch (error) {
      const message = writeFailure(error, PHONE_DRAFT_MESSAGES.couldntSave, PHONE_PEOPLE_MESSAGES.gonePerson);
      if (isMounted.current && isNotFound(error)) setRefusedAsGone(true);
      if (isMounted.current && message) setFailure(message);
      return false;
    } finally {
      if (isMounted.current) setIsSaving(false);
    }
  }

  async function copy(openProfile: boolean): Promise<void> {
    if (isBusy || copyBlock !== null) return;
    Keyboard.dismiss();
    setFailure(null);
    setIsCopying(true);
    const isCopied = await copyText(text);
    if (!isMounted.current) return;
    setIsCopying(false);
    if (!isCopied) {
      setFailure(MESSAGES.copyFailed);
      return;
    }
    say(MESSAGES.copied);
    // What was copied is what is kept, so the saved message and the one that was sent can't differ.
    if (!(await save(kind))) return;
    setCopied(kind);
    // A toast would show behind this sheet, so a link that won't open is said here.
    if (openProfile && profileUrl && isMounted.current && !(await openLink(profileUrl, false)) && isMounted.current) setFailure(LINK_MESSAGES.couldntOpen);
  }

  /**
   * Saves every edited message but the one being written, and says which are left unsaved because they are over the
   * limit (the others are saved first), or "failed" when a save didn't go through, with its reason shown.
   */
  async function keepEdits(): Promise<OutreachDraftKind[] | "failed"> {
    const tooLong: OutreachDraftKind[] = [];
    for (const which of OUTREACH_DRAFT_KINDS) {
      // A message being written is replaced by the answer; an edit of it would only be saved over that.
      if (which === writing || texts[which] === saved[which]) continue;
      if (isOutreachDraftTooLong(which, texts[which])) tooLong.push(which);
      else if (!(await save(which))) return "failed";
    }
    return tooLong;
  }

  async function markSent(): Promise<void> {
    const status = copied === kind ? outreachSentStatus(kind, person.status) : null;
    if (isBusy || status === null) return;
    // Edits are kept before the message is marked sent, so closing afterwards loses nothing.
    const left = await keepEdits();
    if (!isMounted.current || left === "failed") return;
    // Only the message being sent has to be within its limit; another's over-long edit stays on screen, unsaved.
    if (left.includes(kind)) {
      setFailure(MESSAGES.noteTooLong);
      return;
    }
    setIsMarking(true);
    setFailure(null);
    const result = await onMarkSent(person, status);
    if (!isMounted.current) return;
    setIsMarking(false);
    if (!result.saved) {
      // Gone: nothing more can be saved for them, and Close just closes.
      if (result.gone) setRefusedAsGone(true);
      setFailure(result.failure);
      return;
    }
    if (left.length === 0) {
      onClose();
      return;
    }
    // The sheet stays open on the edit that couldn't be saved, so the question about the message just sent is answered, and said so here.
    setCopied(null);
    setUndoMark(result.undo);
    say(PHONE_DRAFT_MESSAGES.markedOtherNotSaved);
  }

  async function undoMarked(): Promise<void> {
    if (isBusy || undoMark === null) return;
    setIsUndoing(true);
    setFailure(null);
    const result = await undoMark.run();
    if (!isMounted.current) return;
    setIsUndoing(false);
    if (result.undone) {
      setUndoMark(null);
      say(PHONE_PEOPLE_MESSAGES.undone);
      return;
    }
    if (result.gone) setRefusedAsGone(true);
    setFailure(result.failure);
  }

  async function close(): Promise<void> {
    if (isSaving || isMarking || isCopying || isUndoing) return;
    // Gone, so an edit has nowhere to be saved: closing throws it away.
    if (isGone) {
      onClose();
      return;
    }
    const left = await keepEdits();
    if (!isMounted.current || left === "failed") return;
    if (left.length > 0) confirmDiscard(onClose);
    else onClose();
  }

  return {
    kind,
    setKind,
    text,
    setText,
    writing,
    name: personDisplayName(person),
    isSaving,
    isMarking,
    isUndoing,
    isBusy,
    canWrite: isAiEnabled(user),
    isTooLong,
    copyBlock,
    profileUrl,
    sentStatus: !isGone && copied === kind ? outreachSentStatus(kind, person.status) : null,
    isWaitAnnounced: startedHere,
    notice,
    failure: isGone ? PHONE_PEOPLE_MESSAGES.gonePerson : failure,
    // Offered while it can work: not once anything newer is saved for them (the button would only ever fail), and not once they are gone.
    canUndoMark: undoMark !== null && !isGone && (isUndoing || isMarkLatest),
    write,
    copy,
    markSent,
    undoMarked,
    close,
  };
}
