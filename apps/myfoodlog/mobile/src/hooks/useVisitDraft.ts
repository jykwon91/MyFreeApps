import { useReducer } from "react";
import type { VisitDraft } from "../types/VisitDraft";
import type { VisitDraftAction } from "../types/VisitDraftAction";
import { EMPTY_VISIT_DRAFT, visitDraftReducer } from "../utils/visitDraftReducer";

/** The visit being logged, and how the form changes it. */
export function useVisitDraft(): [VisitDraft, (action: VisitDraftAction) => void] {
  return useReducer(visitDraftReducer, EMPTY_VISIT_DRAFT);
}
