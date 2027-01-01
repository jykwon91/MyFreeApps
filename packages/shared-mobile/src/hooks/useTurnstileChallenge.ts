import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AppState } from "react-native";
import type { TurnstileChallengeHandle } from "../types/TurnstileChallengeHandle";
import type { TurnstileChallengeState } from "../types/TurnstileChallengeState";
import { isStaleTurnstileToken } from "../utils/isStaleTurnstileToken";

/**
 * Holds the token for one `TurnstileChallenge`, as `useTurnstileToken` does on the website. Cloudflare tokens work
 * once, and the server spends one even when it then refuses the request (email taken, rate limit), so call
 * `reset()` after any failed submit, or the retry sends a spent token and is refused as expired. A token also goes
 * stale on its own (~300 s): when the app comes back to the foreground, one older than that is dropped and a fresh
 * check started, because the widget's own `expired` can't arrive while iOS has the page's JavaScript suspended.
 */
export function useTurnstileChallenge(siteKey: string, baseUrl: string): TurnstileChallengeState {
  const ref = useRef<TurnstileChallengeHandle>(null);
  const [token, setToken] = useState("");
  const [problem, setProblem] = useState<string>();
  /** When the held token arrived (epoch ms); null while there is none. */
  const arrivedAt = useRef<number | null>(null);

  const onToken = useCallback((next: string) => {
    arrivedAt.current = Date.now();
    setToken(next);
    setProblem(undefined);
  }, []);
  const onExpire = useCallback(() => {
    arrivedAt.current = null;
    setToken("");
  }, []);
  const reset = useCallback((next?: string) => {
    arrivedAt.current = null;
    setToken("");
    setProblem(next);
    ref.current?.reset();
  }, []);

  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state !== "active" || arrivedAt.current === null) return;
      if (isStaleTurnstileToken(arrivedAt.current, Date.now())) reset();
    });
    return () => subscription.remove();
  }, [reset]);

  const challengeProps = useMemo(
    () => ({ ref, siteKey, baseUrl, onToken, onExpire, error: problem }),
    [siteKey, baseUrl, onToken, onExpire, problem],
  );

  return { token, isReady: siteKey === "" || token !== "", reset, showProblem: setProblem, challengeProps };
}
