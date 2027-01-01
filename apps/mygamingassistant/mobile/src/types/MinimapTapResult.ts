import type { MapZone } from "@mygamingassistant/api-client/types/game";
import type { MinimapPin } from "./MinimapPin";

/** What a tap on the minimap landed on. */
export type MinimapTapResult =
  | { kind: "pin"; lineupId: string }
  | { kind: "cluster"; pins: readonly MinimapPin[] }
  | { kind: "zone"; zone: MapZone }
  | { kind: "none" };
