import { useCallback, useState } from "react";
import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";
import type { TurnstileTokenState } from "@/games/wow-forever/types/turnstileTokenState";

/** A Cloudflare Turnstile token for one request. Tokens are single-use. */
export function useTurnstileToken(): TurnstileTokenState {
  const [token, setToken] = useState("");
  const [resetKey, setResetKey] = useState(0);
  const [expired, setExpired] = useState(false);

  const onVerify = useCallback((next: string) => {
    setToken(next);
    setExpired(false);
  }, []);
  const onExpire = useCallback(() => {
    setToken("");
    setExpired(true);
  }, []);
  const reset = useCallback(() => {
    setToken("");
    setExpired(false);
    setResetKey((k) => k + 1);
  }, []);

  return { needsToken: getWowPlatform().turnstileSiteKey() !== "", token, resetKey, expired, onVerify, onExpire, reset };
}
