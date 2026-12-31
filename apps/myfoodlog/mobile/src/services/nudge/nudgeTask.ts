import * as Location from "expo-location";
import * as TaskManager from "expo-task-manager";
import { NUDGE_GEOFENCE_TASK } from "../../constants/nudge";
import { handleGeofenceExit } from "./nudgeService";

interface GeofenceEvent {
  eventType: Location.GeofencingEventType;
  region: { identifier?: string };
}

/**
 * Where the phone delivers a geofence exit, even with the app closed. It must be defined when the app's JavaScript
 * loads (the app's entry file, index.js, imports this before anything else), because the phone starts the app in the background to run it. Only the
 * event's kind and the region's id are read: no coordinates, so none can be logged or kept.
 */
TaskManager.defineTask<GeofenceEvent>(NUDGE_GEOFENCE_TASK, async ({ data, error }) => {
  if (error || !data || data.eventType !== Location.GeofencingEventType.Exit || !data.region.identifier) return;
  await handleGeofenceExit(data.region.identifier, new Date());
});
