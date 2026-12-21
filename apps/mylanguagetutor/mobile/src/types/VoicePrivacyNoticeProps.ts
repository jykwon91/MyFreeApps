import type { RecognizerPrivacy } from "./RecognizerPrivacy";

export interface VoicePrivacyNoticeProps {
  privacy: RecognizerPrivacy;
  /** False while the check that gates starting the conversation is not done. */
  canContinue: boolean;
  onContinue: () => void;
  onTypeInstead: () => void;
}
