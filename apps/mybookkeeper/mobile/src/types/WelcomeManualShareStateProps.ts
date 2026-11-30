import type { WelcomeManualResponse } from "@mybookkeeper/api-client/types/welcome-manual/welcome-manual-response";
import type { MutableRefObject } from "react";
import type { useWelcomeManualShare } from "../features/welcomeManuals/useWelcomeManualShare";

/** What the share screen shows for a manual's link: paused, live or off, and the ways to act on it. */
export interface WelcomeManualShareStateProps {
  manual: WelcomeManualResponse;
  share: ReturnType<typeof useWelcomeManualShare>;
  canWrite: boolean;
  /** Keeps a second confirm from opening while one is up. */
  asking: MutableRefObject<boolean>;
  onCopy: (text: string, done: string) => void;
  onSend: (token: string) => void;
}
