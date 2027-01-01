import { useCallback, useState } from "react";
import type { EndpointDraftState } from "../types/EndpointDraftState";
import type { EndpointField } from "../types/EndpointField";

/** What's typed in the directions' From and To boxes, over the names of the ends they show when nothing is being typed. */
export function useEndpointDraft(titles: Readonly<Record<EndpointField, string>>): EndpointDraftState {
  const [draft, setDraft] = useState<EndpointDraftState["draft"]>(null);
  const isEdited = draft !== null && draft.text !== titles[draft.field];
  const textOf = useCallback((field: EndpointField) => (draft?.field === field ? draft.text : titles[field]), [draft, titles]);
  const focus = useCallback((field: EndpointField) => setDraft((now) => (now?.field === field ? now : { field, text: titles[field] })), [titles]);
  const type = useCallback((field: EndpointField, text: string) => setDraft({ field, text }), []);
  const blur = useCallback(
    (field: EndpointField) => setDraft((now) => (now?.field === field && now.text === titles[field] ? null : now)),
    [titles],
  );
  const clear = useCallback(() => setDraft(null), []);
  return { draft, isEdited, textOf, focus, type, blur, clear };
}
