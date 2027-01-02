import * as Location from "expo-location";
import { NUDGE_GEOFENCE_RADIUS_M, NUDGE_GEOFENCE_TASK } from "../../constants/nudge";

/**
 * Watches one circle around the restaurant for the owner leaving it. Starting replaces any region the task had, so at
 * most one is ever active. The region is the restaurant's own position, never the phone's.
 */
export async function startVisitGeofence(visitClientId: string, coordinates: { latitude: number; longitude: number }): Promise<void> {
  await Location.startGeofencingAsync(NUDGE_GEOFENCE_TASK, [
    { identifier: visitClientId, latitude: coordinates.latitude, longitude: coordinates.longitude, radius: NUDGE_GEOFENCE_RADIUS_M, notifyOnEnter: false, notifyOnExit: true },
  ]);
}

/** Stops watching. Fine when nothing is being watched. */
export async function stopVisitGeofence(): Promise<void> {
  if (await Location.hasStartedGeofencingAsync(NUDGE_GEOFENCE_TASK)) await Location.stopGeofencingAsync(NUDGE_GEOFENCE_TASK);
}
