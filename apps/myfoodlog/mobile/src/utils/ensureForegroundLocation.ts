import * as Location from "expo-location";
import { confirmLocationUse } from "./confirmLocationUse";

/** Allowed; the owner said Not now at the app's own explanation; or the phone won't ask (refused for good). */
export type ForegroundLocation = "granted" | "declined" | "denied";

/**
 * Whether the phone's position can be asked for just now (When-In-Use only). Asks only when it isn't allowed and may
 * still be asked, and only after the app's own explanation: `rationaleBody` words it for the tap that wanted the position.
 */
export async function ensureForegroundLocation(rationaleBody?: string): Promise<ForegroundLocation> {
  const current = await Location.getForegroundPermissionsAsync();
  if (current.granted) return "granted";
  if (!current.canAskAgain) return "denied";
  if (!(await confirmLocationUse(rationaleBody))) return "declined";
  const asked = await Location.requestForegroundPermissionsAsync();
  return asked.granted ? "granted" : "denied";
}
