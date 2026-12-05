import { useCallback, useState } from "react";

/** Search words kept on the screen: a link's search starts them off, and a different one arriving replaces them. */
export function useLinkedQuery(linked: string): [string, (text: string) => void] {
  const [state, setState] = useState({ linked, text: linked });
  if (state.linked !== linked) setState({ linked, text: linked });
  const setText = useCallback((text: string) => setState((current) => ({ ...current, text })), []);
  return [state.text, setText];
}
