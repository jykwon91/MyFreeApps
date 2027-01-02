import { askChoice } from "@platform/mobile";
import { VOICE_COPY } from "../constants/voice";

/** The app's own explanation, before the phone's prompts: resolves true on Continue, false on Not now or a dismissal. */
export function confirmVoiceUse(): Promise<boolean> {
  return new Promise((resolve) => {
    askChoice(VOICE_COPY.rationaleTitle, VOICE_COPY.rationaleBody, [
      { text: VOICE_COPY.rationaleNotNow, style: "cancel", onPress: () => resolve(false) },
      { text: VOICE_COPY.rationaleContinue, onPress: () => resolve(true) },
    ]);
  });
}
