import { useEffect, useState } from "react";

/**
 * A search box's text, whose trimmed form is saved elsewhere (the URL) once typing pauses for `delayMs`.
 * `saved` is what's there now; a new `save` restarts the pause, so memoize it.
 */
export function useDelayedSearchText(saved: string, delayMs: number, save: (next: string) => void): [string, (text: string) => void] {
  const [text, setText] = useState(saved);
  const [seen, setSeen] = useState(saved);
  const [written, setWritten] = useState<string | null>(null);

  // The saved value can change underneath (a link, Back, Clear filters): follow it. Not our own write:
  // it can render after more typing, and a trimmed "linen " must keep its space.
  if (saved !== seen) {
    setSeen(saved);
    setWritten(null);
    if (saved !== written && saved !== text.trim()) setText(saved);
  }

  useEffect(() => {
    const next = text.trim();
    if (next === saved) return undefined;
    const timer = setTimeout(() => {
      setWritten(next);
      save(next);
    }, delayMs);
    return () => clearTimeout(timer);
  }, [text, saved, delayMs, save]);

  return [text, setText];
}
