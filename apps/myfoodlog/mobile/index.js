// The app's entry. The geofence task has to be defined when the JavaScript loads, before any screen: the phone starts
// the app in the background to deliver a geofence exit, and no layout has rendered then. Keep the import first.
import "./src/services/nudge/nudgeTask";
import "expo-router/entry";
