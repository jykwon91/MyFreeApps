import { WELCOME_MANUAL_SHARE_PAUSED_MESSAGES as PAUSED } from "@mybookkeeper/api-client/constants/welcomeManualSharePaused";
import {
  useEnableWelcomeManualShareMutation,
  useRenewWelcomeManualShareMutation,
  useRevokeWelcomeManualShareMutation,
  useUpdateWelcomeManualShareMutation,
} from "@mybookkeeper/api-client/store/welcomeManualsApi";
import { useToast } from "@platform/mobile";
import { useState } from "react";
import { WELCOME_MANUAL_SHARE_MESSAGES as MESSAGES } from "../../constants/welcomeManualForms";
import { useWrite } from "../../lib/useWrite";
import { shareFailure } from "./welcomeManualFailure";
import { WRITE_RESULT } from "../../constants/writeResults";

type Doing = "turn on sharing" | "make a new code" | "make a new link" | "stop sharing";

/**
 * Turning a manual's share link on and off, and making a new code or link. Each is sent once, never retried by itself.
 * A new link (for a link paused by wrong codes) is one request that replaces the link and code.
 */
export function useWelcomeManualShare(manualId: string) {
  const { showToast } = useToast();
  const [enableShare] = useEnableWelcomeManualShareMutation();
  const [updateShare] = useUpdateWelcomeManualShareMutation();
  const [renewShare] = useRenewWelcomeManualShareMutation();
  const [revokeShare] = useRevokeWelcomeManualShareMutation();
  const write = useWrite();
  const [doing, setDoing] = useState<Doing>("turn on sharing");

  async function run(what: Doing, action: () => Promise<unknown>, done: string): Promise<void> {
    setDoing(what);
    if ((await write.run(action)) === WRITE_RESULT.done) showToast(done);
  }

  return {
    enable: () => run("turn on sharing", () => enableShare(manualId).unwrap(), MESSAGES.enabled),
    newCode: () => run("make a new code", () => updateShare(manualId).unwrap(), MESSAGES.newCodeMade),
    newLink: () => run("make a new link", () => renewShare(manualId).unwrap(), PAUSED.made),
    revoke: () => run("stop sharing", () => revokeShare(manualId).unwrap(), MESSAGES.revoked),
    isBusy: write.isBusy,
    doing: write.isBusy ? doing : null,
    failure: write.error ? shareFailure(write.error, doing) : null,
  };
}
