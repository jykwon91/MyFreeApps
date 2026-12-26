import { useState } from "react";
import { REFINEMENT_TOASTS } from "../constants/refinementToasts";
import {
  useAcceptFlaggedMutation,
  useAcceptPendingMutation,
  useNavigateRefinementMutation,
  useRequestAlternativeMutation,
  useSkipTargetMutation,
  useSupplyCustomRewriteMutation,
} from "../store/resumeRefinementApi";
import type { NavDirection } from "../types/resume-refinement/nav-direction";
import type { RefinementProposalControls } from "../types/resume-refinement/refinement-proposal-controls";
import type { RefinementProposalOptions } from "../types/resume-refinement/refinement-proposal-options";
import type { RefinementSession } from "../types/resume-refinement/refinement-session";
import { SuggestionMode } from "../types/resume-refinement/suggestion-mode";
import { sessionRefusalError } from "../utils/sessionRefusalError";

/**
 * The suggestion card for the website and the phone: accept, accept what the fact guard held,
 * write my own, chat with the assistant, another take, skip, and moving to the previous or next
 * suggestion. They share one busy state, so a move and an answer are never both on their way.
 * Each failure goes to `onError`, and nothing typed is lost to one.
 */
export function useRefinementProposal(
  session: Pick<RefinementSession, "id" | "target_index" | "turn_count">,
  { onSuccess, onError, externalPending = false }: RefinementProposalOptions,
): RefinementProposalControls {
  const [mode, setMode] = useState<SuggestionMode>(SuggestionMode.VIEW);
  const [customText, setCustomText] = useState("");
  const [composerText, setComposerText] = useState("");
  const [draftTarget, setDraftTarget] = useState(session.target_index);
  // Set at send time with the turn count before it; cleared when the real turn rows arrive (the
  // count goes up), not when the request settles, which would flicker the bubble out before the
  // refetched history holds it.
  const [pendingEcho, setPendingEcho] = useState<{ text: string; baselineTurnCount: number } | null>(null);

  const [acceptPending, accept] = useAcceptPendingMutation();
  const [acceptFlagged, flaggedAccept] = useAcceptFlaggedMutation();
  const [supplyCustom, custom] = useSupplyCustomRewriteMutation();
  const [requestAlternative, alternative] = useRequestAlternativeMutation();
  const [skipTarget, skipping] = useSkipTargetMutation();
  const [navigateRefinement, navigation] = useNavigateRefinementMutation();

  // Cleared during render, in the same render the real turn arrives.
  if (pendingEcho && session.turn_count > pendingEcho.baselineTurnCount) {
    setPendingEcho(null);
  }

  // A rewrite typed for one suggestion is not offered for another: moving to a different one empties it.
  if (draftTarget !== session.target_index) {
    setDraftTarget(session.target_index);
    setCustomText("");
  }

  // Which suggestion an answer (or a reply, or another take) is for, so the server refuses it if the session has
  // moved on since.
  const answer = { id: session.id, seen_target_index: session.target_index, seen_turn_count: session.turn_count };

  const isPending =
    accept.isLoading ||
    flaggedAccept.isLoading ||
    custom.isLoading ||
    alternative.isLoading ||
    skipping.isLoading ||
    navigation.isLoading ||
    externalPending;

  async function run(action: () => Promise<unknown>, after: () => void): Promise<void> {
    try {
      const answer = await action();
      after();
      // The action is saved either way; a spent cap only means no next suggestion yet.
      const refusal = sessionRefusalError(answer);
      if (refusal) onError(refusal);
    } catch (error) {
      onError(error);
    }
  }

  return {
    mode,
    openCustom: () => setMode(SuggestionMode.CUSTOM),
    closeCustom: () => setMode(SuggestionMode.VIEW),
    // Closing it and throwing the draft away, for a screen that asked "discard?" first.
    discardCustom: () => {
      setMode(SuggestionMode.VIEW);
      setCustomText("");
    },
    customText,
    setCustomText,
    composerText,
    setComposerText,
    pendingEcho: pendingEcho?.text ?? null,
    isPending,
    isAccepting: accept.isLoading,
    isForcing: flaggedAccept.isLoading,
    isSubmittingCustom: custom.isLoading,
    isSkipping: skipping.isLoading,
    isNavigating: navigation.isLoading,
    isRegenerating: alternative.isLoading || externalPending,
    accept: () =>
      run(
        () => acceptPending(answer).unwrap(),
        () => {
          onSuccess(REFINEMENT_TOASTS.applied);
          setMode(SuggestionMode.VIEW);
          setCustomText("");
        },
      ),
    // The backend records the confirmed phrases for the session, so the guard never flags them again.
    forceAccept: () =>
      run(
        () => acceptFlagged(answer).unwrap(),
        () => {
          onSuccess(REFINEMENT_TOASTS.applied);
          setMode(SuggestionMode.VIEW);
          setCustomText("");
          setComposerText("");
        },
      ),
    submitCustom: async () => {
      const text = customText.trim();
      if (!text) return;
      await run(
        () => supplyCustom({ ...answer, user_text: text }).unwrap(),
        () => {
          onSuccess(REFINEMENT_TOASTS.customApplied);
          setMode(SuggestionMode.VIEW);
          setCustomText("");
        },
      );
    },
    // The input clears at once with an optimistic bubble; a failure puts the text back.
    send: async () => {
      const text = composerText.trim();
      if (!text) return;
      setComposerText("");
      setPendingEcho({ text, baselineTurnCount: session.turn_count });
      try {
        const answered = await requestAlternative({ ...answer, hint: text }).unwrap();
        const refusal = sessionRefusalError(answered);
        if (refusal) onError(refusal);
      } catch (error) {
        setPendingEcho(null);
        setComposerText(text);
        onError(error);
      }
    },
    regenerate: () => run(() => requestAlternative({ ...answer, hint: undefined }).unwrap(), () => undefined),
    skip: () => run(() => skipTarget(answer).unwrap(), () => {
      setMode(SuggestionMode.VIEW);
      setCustomText("");
    }),
    move: (direction: NavDirection) => run(() => navigateRefinement({ id: session.id, direction }).unwrap(), () => undefined),
  };
}
