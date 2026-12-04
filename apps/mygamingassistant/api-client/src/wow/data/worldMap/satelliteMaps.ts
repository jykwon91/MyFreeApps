import manifest from "./satellite.json";
import type { SatelliteManifest } from "../../types/mapStyle/satelliteManifest";

/** Which maps have a satellite view, and the client build their images come from. */
export const SATELLITE_MAPS: SatelliteManifest = {
  build: manifest.build,
  width: manifest.width,
  height: manifest.height,
  maps: manifest.maps,
};
