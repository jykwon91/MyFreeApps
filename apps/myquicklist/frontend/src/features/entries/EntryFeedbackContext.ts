import { createContext } from "react";
import type { EntryFeedback } from "@/types/entry-feedback";

/** Provided by each page that lists notes (Capture, Lists). */
export const EntryFeedbackContext = createContext<EntryFeedback | null>(null);
