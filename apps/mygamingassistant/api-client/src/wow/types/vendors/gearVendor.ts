import type { Faction } from "../worldMap";
import type { VendorPlace } from "./vendorPlace";

export interface GearVendor {
  npcId: number;
  name: string;
  title: string;
  faction: Faction;
  places: VendorPlace[];
}
