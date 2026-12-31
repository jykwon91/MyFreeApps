import { askChoice } from "@platform/mobile";
import { LOCATION_COPY } from "../constants/location";

/** The app's own explanation, before the phone's prompt: resolves true on Continue, false on Not now or a dismissal. */
export function confirmLocationUse(body: string = LOCATION_COPY.rationaleBody): Promise<boolean> {
  return new Promise((resolve) => {
    askChoice(LOCATION_COPY.rationaleTitle, body, [
      { text: LOCATION_COPY.rationaleNotNow, style: "cancel", onPress: () => resolve(false) },
      { text: LOCATION_COPY.rationaleContinue, onPress: () => resolve(true) },
    ]);
  });
}
