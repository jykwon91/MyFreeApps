import { getWowPlatform } from "@mygamingassistant/api-client/wow/lib/platform/wowPlatform";
import type { TurnstileTokenState } from "@mygamingassistant/api-client/wow/types/turnstileTokenState";
import { TurnstileChallenge, type TurnstileChallengeHandle } from "@platform/mobile/captcha";
import { useEffect, useRef } from "react";
import { WEB_BASE_URL } from "../../../constants/api";

interface SuggestTurnstileProps {
  turnstile: TurnstileTokenState;
}

/** The human check the website asks for before an idea is read. Shows nothing without a site key (a local backend). */
export default function SuggestTurnstile({ turnstile }: SuggestTurnstileProps) {
  const { resetKey, onVerify, onExpire } = turnstile;
  const challenge = useRef<TurnstileChallengeHandle>(null);
  const lastResetKey = useRef(resetKey);
  useEffect(() => {
    // A spent token asks for a fresh check; the first render's key is the one the check already starts with.
    if (lastResetKey.current === resetKey) return;
    lastResetKey.current = resetKey;
    challenge.current?.reset();
  }, [resetKey]);
  return <TurnstileChallenge baseUrl={WEB_BASE_URL} onExpire={onExpire} onToken={onVerify} ref={challenge} siteKey={getWowPlatform().turnstileSiteKey()} />;
}
