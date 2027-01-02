import { Platform } from "react-native";

/** Apple Maps needs no key, so the iPhone has a map; Android would need a Google Maps key this app doesn't have, so it has the list only. */
export function isMapAvailable(): boolean {
  return Platform.OS === "ios";
}
