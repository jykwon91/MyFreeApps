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
import { WELCOME_MANUAL_SHARE_DOING as DOING } from "../../constants/welcomeManualShareDoing";
import type { WelcomeManualShareDoing } from "../../types/WelcomeManualShareDoing";


/**
 * Turning a manual's share link on and off, and making a new code or link. Each is sent once, never retried by itself.
 * A new link (for a link paused by wrong codes) is one request that replaces the link and code.
 */
export function useWelcomeManualShare(manualId: string, shareToken: string | null) {
  const { showToast } = useToast();
  const [enableShare] = useEnableWelcomeManualShareMutation();
  const [updateShare] = useUpdateWelcomeManualShareMutation();
  const [renewShare] = useRenewWelcomeManualShareMutation();
  const [revokeShare] = useRevokeWelcomeManualShareMutation();
  const write = useWrite();
  const [doing, setDoing] = useState<WelcomeManualShareDoing>(DOING.enable);

  /** `action` sends the write and returns the toast for when it's done. */
  async function run(what: WelcomeManualShareDoing, action: () => Promise<string>): Promise<void> {
    setDoing(what);
    let done = "";
    const result = await write.run(async () => {
      done = await action();
    });
    if (result === WRITE_RESULT.done) showToast(done);
  }

  return {
    enable: () => run(DOING.enable, async () => {
      await enableShare(manualId).unwrap();
      return MESSAGES.enabled;
    }),
    // A share paused since this screen loaded gets a new link with its new code.
    newCode: () => run(DOING.newCode, async () => {
      const share = await updateShare(manualId).unwrap();
      return share.share_token === shareToken ? MESSAGES.newCodeMade : PAUSED.made;
    }),
    newLink: () => run(DOING.newLink, async () => {
      await renewShare(manualId).unwrap();
      return PAUSED.made;
    }),
    revoke: () => run(DOING.revoke, async () => {
      await revokeShare(manualId).unwrap();
      return MESSAGES.revoked;
    }),
    isBusy: write.isBusy,
    doing: write.isBusy ? doing : null,
    failure: write.error ? shareFailure(write.error, doing) : null,
  };
}
