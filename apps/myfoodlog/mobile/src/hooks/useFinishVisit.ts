import { useCreateDishMutation } from "@myfoodlog/api-client/store/dishesApi";
import { useExtractDishesMutation } from "@myfoodlog/api-client/store/dishExtractionApi";
import { useGetRecentVisitsQuery, useUpdateVisitMutation } from "@myfoodlog/api-client/store/visitsApi";
import type { VisitUpdateRequest } from "@myfoodlog/api-client/types/visit/visit-update-request";
import type { VisitWithDetails } from "@myfoodlog/api-client/types/visit/visit-with-details";
import { errorName, type ToastVariant, useLeaveWhenSaved, useToast } from "@platform/mobile";
import { useEffect, useRef, useState } from "react";
import { FINISH_VISIT_COPY } from "../constants/finishVisit";
import { VOICE_COPY } from "../constants/voice";
import { useOutbox } from "../features/outbox/useOutbox";
import { finishNudge } from "../services/nudge/nudgeService";
import type { DraftDish } from "../types/DraftDish";
import type { FinishDraft } from "../types/FinishDraft";
import { applyExtraction } from "../utils/applyExtraction";
import { noteText, singleLine } from "../utils/controlCharacters";
import { extractFailureMessage } from "../utils/extractFailureMessage";
import { joinNotes } from "../utils/joinNotes";

/** What changed in the visit itself, as PATCH /visits/{id} takes it; null when nothing did. */
function visitChanges(visit: VisitWithDetails, draft: FinishDraft): VisitUpdateRequest | null {
  const notes = noteText(draft.notes);
  const changes: VisitUpdateRequest = {};
  if (notes !== (visit.notes ?? "")) changes.notes = notes === "" ? null : notes;
  if (draft.wouldReturn !== visit.would_return) changes.would_return = draft.wouldReturn;
  return Object.keys(changes).length === 0 ? null : changes;
}

/**
 * Finishing a visit that is already saved: dishes to add (by hand or from a voice memo), the notes and whether to go
 * back. A memo's words become suggestions the owner looks over; nothing is saved until Save. With no signal, or when
 * the server can't make suggestions, the words go into the notes instead, so they aren't lost.
 */
export function useFinishVisit(visit: VisitWithDetails) {
  const { isOnline } = useOutbox();
  const { showToast } = useToast();
  const [extract, extraction] = useExtractDishesMutation();
  const [updateVisit] = useUpdateVisitMutation();
  const { refetch: reloadVisits } = useGetRecentVisitsQuery();
  const [createDish] = useCreateDishMutation();
  const [draft, setDraft] = useState<FinishDraft>({ dishes: [], notes: visit.notes ?? "", wouldReturn: visit.would_return });
  const [isSaving, setIsSaving] = useState(false);
  // The form as it is when a memo's answer arrives, which may be after the owner typed more.
  const latestDraft = useRef(draft);
  useEffect(() => {
    latestDraft.current = draft;
  }, [draft]);
  const { isLeaving, leave } = useLeaveWhenSaved("/");

  const dishes = draft.dishes.filter((dish) => singleLine(dish.name) !== "");
  const changes = visitChanges(visit, draft);
  const canSave = changes !== null || dishes.length > 0;

  function keepWords(transcript: string, message: string, variant: ToastVariant): void {
    setDraft((current) => ({ ...current, notes: joinNotes(current.notes, transcript) }));
    showToast(message, variant);
  }

  async function onTranscript(transcript: string): Promise<void> {
    if (!isOnline) {
      keepWords(transcript, VOICE_COPY.offlineKept, "success");
      return;
    }
    try {
      const response = await extract({ transcript, place_name: visit.place_name }).unwrap();
      const { added, ...next } = applyExtraction(latestDraft.current, response, visit.dishes.length);
      setDraft(next);
      if (added === 0) keepWords(transcript, VOICE_COPY.nothingFound, "success");
      else showToast(VOICE_COPY.suggestionsFound(added), "success");
    } catch (error) {
      keepWords(transcript, extractFailureMessage(error), "error");
    } finally {
      // The words were only ever held for this request.
      extraction.reset();
    }
  }

  async function save(): Promise<void> {
    setIsSaving(true);
    try {
      if (changes !== null) await updateVisit({ visitId: visit.id, changes }).unwrap();
      const unsaved: DraftDish[] = [];
      for (const dish of dishes) {
        try {
          await createDish({ visit_id: visit.id, client_id: dish.client_id, name: singleLine(dish.name), reaction: dish.reaction, order_again: dish.order_again }).unwrap();
        } catch {
          unsaved.push(dish);
        }
      }
      if (unsaved.length > 0) {
        setDraft((current) => ({ ...current, dishes: unsaved }));
        showToast(FINISH_VISIT_COPY.savedPartly, "error");
        return;
      }
      // The dishes were added one by one, which doesn't reload the visits that show them.
      void reloadVisits();
      showToast(FINISH_VISIT_COPY.saved, "success");
      finishNudge(visit.client_id).catch((error: unknown) => console.warn("Couldn't clear the reminder", errorName(error)));
      leave();
    } catch {
      showToast(FINISH_VISIT_COPY.saveFailed, "error");
    } finally {
      setIsSaving(false);
    }
  }

  return {
    draft,
    setDraft,
    isFinding: extraction.isLoading,
    isBusy: isSaving || isLeaving,
    canSave,
    onTranscript: (transcript: string) => void onTranscript(transcript),
    save,
  };
}
