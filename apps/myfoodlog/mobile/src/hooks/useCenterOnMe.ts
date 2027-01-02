import { useToast } from "@platform/mobile";
import * as Location from "expo-location";
import { useState } from "react";
import { LOCATION_COPY, LOCATION_FIX_TIMEOUT_MS } from "../constants/location";
import { MAP_CENTER_DELTA, MAP_COPY } from "../constants/map";
import type { MapRegion } from "../types/MapRegion";
import { ensureForegroundLocation } from "../utils/ensureForegroundLocation";
import { firstFixWithin } from "../utils/firstFixWithin";

/**
 * "Center on me": one look at where the phone is, handed straight to the map, then forgotten. Uses the same When-In-Use
 * permission as Find places (asking, with the app's own explanation, only if it isn't allowed yet). The map never
 * follows the owner and shows no dot for them: nothing watches, and nothing keeps the position.
 */
export function useCenterOnMe(moveMapTo: (region: MapRegion) => void): { isCentering: boolean; center: () => Promise<void> } {
  const { showToast } = useToast();
  const [isCentering, setIsCentering] = useState(false);

  async function center(): Promise<void> {
    setIsCentering(true);
    try {
      const outcome = await ensureForegroundLocation(LOCATION_COPY.centerRationaleBody);
      if (outcome === "denied") showToast(MAP_COPY.centerDenied, "error");
      if (outcome !== "granted") return;
      const fix = await firstFixWithin(() => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), LOCATION_FIX_TIMEOUT_MS);
      if (fix === null) {
        showToast(MAP_COPY.centerUnavailable, "error");
        return;
      }
      moveMapTo({ latitude: fix.coords.latitude, longitude: fix.coords.longitude, latitudeDelta: MAP_CENTER_DELTA, longitudeDelta: MAP_CENTER_DELTA });
    } catch {
      showToast(MAP_COPY.centerUnavailable, "error");
    } finally {
      setIsCentering(false);
    }
  }

  return { isCentering, center };
}
