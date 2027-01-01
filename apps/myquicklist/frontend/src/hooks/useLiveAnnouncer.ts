import { useCallback, useState } from "react";

const REPEAT_MARK = "\u00a0";

/**
 * The page's one polite live region. Saying the same words twice in a row
 * changes the text anyway (a trailing no-break space), so it's read again.
 */
export function useLiveAnnouncer(): { message: string; announce: (text: string) => void } {
  const [message, setMessage] = useState("");
  const announce = useCallback((text: string) => {
    setMessage((previous) => (previous === text ? `${text}${REPEAT_MARK}` : text));
  }, []);
  return { message, announce };
}
