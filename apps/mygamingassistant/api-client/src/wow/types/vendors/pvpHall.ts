import type { PlayerFaction } from "../worldMap";

/** The door of one of Classic's PvP halls. */
export interface PvpHall {
  faction: PlayerFaction;
  name: string;
  zoneId: number;
  zoneName: string;
  x: number;
  y: number;
}
