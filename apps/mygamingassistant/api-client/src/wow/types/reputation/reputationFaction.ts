import type { Faction } from "../worldMap";

/** A faction that has reputation rewards. `side` N = either side may earn it. */
export interface ReputationFaction {
  id: number;
  name: string;
  side: Faction;
}
