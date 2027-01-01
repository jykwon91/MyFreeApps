import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { TurnstileTokenState } from "@mygamingassistant/api-client/wow/types/turnstileTokenState";
import { TurnstileChallenge, type TurnstileChallengeHandle } from "@platform/mobile/captcha";
import { useEffect, useRef } from "react";
import { WEB_BASE_URL } from "../../../constants/api";

interface HumanCheckProps {
  turnstile: TurnstileTokenState;
  /** The form the token is for, when the backend only takes a token minted for it. */
  action?: string;
  /** Folds into one "Check done" line once passed, for a screen where the check sits beside a keyboard. */
  collapseWhenDone?: boolean;
}

/** The human check the website asks for before a public, paid call is made. Shows nothing without a site key (a local backend). */
export default function HumanCheck({ turnstile, action, collapseWhenDone = false }: HumanCheckProps) {
  const { resetKey, onVerify, onExpire } = turnstile;
  const challenge = useRef<TurnstileChallengeHandle>(null);
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    // A spent token asks for a fresh check; the first render's key is the one the check already starts with.
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    challenge.current?.reset();
  }, [resetKey]);
  return (
    <TurnstileChallenge
      action={action}
      baseUrl={WEB_BASE_URL}
      collapseWhenDone={collapseWhenDone}
      onExpire={onExpire}
      onToken={onVerify}
      ref={challenge}
      siteKey={getWowPlatform().turnstileSiteKey()}
    />
  );
}
