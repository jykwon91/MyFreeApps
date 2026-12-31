import { useFindNearbyPlacesMutation } from "@myfoodlog/api-client/store/placesApi";
import * as Location from "expo-location";
import { useState } from "react";
import { LOCATION_COPY, LOCATION_FIX_TIMEOUT_MS } from "../constants/location";
import type { FindPlacesState } from "../types/FindPlacesState";
import { confirmLocationUse } from "../utils/confirmLocationUse";
import { lookupFailureMessage, lookupFailureOf } from "../utils/lookupFailureOf";
import { firstFixWithin } from "../utils/firstFixWithin";

const IDLE: FindPlacesState = { status: "idle" };

/**
 * "Find places near me". The phone's position is asked for only when the owner taps, with the app's own explanation first
 * (When-In-Use only, once). It goes to our own API for that one request, which rounds it before asking OpenStreetMap.
 * The phone keeps no copy of it: never logged, never stored, not attached to a place typed in.
 */
export function useFindPlaces(): { state: FindPlacesState; find: () => Promise<void> } {
  const [findNearby, lookup] = useFindNearbyPlacesMutation();
  const [state, setState] = useState<FindPlacesState>(IDLE);

  async function hasPermission(): Promise<boolean> {
    const current = await Location.getForegroundPermissionsAsync();
    if (current.granted) return true;
    if (!current.canAskAgain) {
      setState({ status: "failed", message: LOCATION_COPY.denied });
      return false;
    }
    if (!(await confirmLocationUse())) {
      setState(IDLE);
      return false;
    }
    const asked = await Location.requestForegroundPermissionsAsync();
    if (!asked.granted) setState({ status: "failed", message: LOCATION_COPY.denied });
    return asked.granted;
  }

  async function currentFix(): Promise<Location.LocationObject | null> {
    try {
      // A phone with no fix (indoors, no signal) can wait on one for good: after a few seconds, say so.
      const fix = await firstFixWithin(() => Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), LOCATION_FIX_TIMEOUT_MS);
      if (fix === null) setState({ status: "failed", message: LOCATION_COPY.unavailable });
      return fix;
    } catch {
      setState({ status: "failed", message: LOCATION_COPY.unavailable });
      return null;
    }
  }

  async function find(): Promise<void> {
    setState({ status: "busy" });
    if (!(await hasPermission())) return;
    const fix = await currentFix();
    if (fix === null) return;
    try {
      const found = await findNearby({ lat: fix.coords.latitude, lng: fix.coords.longitude }).unwrap();
      setState({ status: "done", items: found.items, attribution: found.attribution });
    } catch (error) {
      setState({ status: "failed", message: lookupFailureMessage(lookupFailureOf(error)) });
    } finally {
      // Nothing keeps the coordinates the request was made with.
      lookup.reset();
    }
  }

  return { state, find };
}
