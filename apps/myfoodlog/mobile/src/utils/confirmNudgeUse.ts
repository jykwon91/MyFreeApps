import { askChoice } from "@platform/mobile";
import { NUDGE_COPY } from "../constants/nudge";

/** The app's own explanation, before the phone's prompts: resolves true on Continue, false on Not now or a dismissal. */
export function confirmNudgeUse(canWatchLocation: boolean): Promise<boolean> {
  return new Promise((resolve) => {
    askChoice(NUDGE_COPY.rationaleTitle, canWatchLocation ? NUDGE_COPY.rationaleBodyIos : NUDGE_COPY.rationaleBodyTimed, [
      { text: NUDGE_COPY.rationaleNotNow, style: "cancel", onPress: () => resolve(false) },
      { text: NUDGE_COPY.rationaleContinue, onPress: () => resolve(true) },
    ]);
  });
}
