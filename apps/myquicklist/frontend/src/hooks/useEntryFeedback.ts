import { useContext } from "react";
import { EntryFeedbackContext } from "@/features/entries/EntryFeedbackContext";
import type { EntryFeedback } from "@/types/entry-feedback";

export function useEntryFeedback(): EntryFeedback {
  const feedback = useContext(EntryFeedbackContext);
  if (feedback === null) throw new Error("useEntryFeedback needs an EntryFeedbackContext provider");
  return feedback;
}
