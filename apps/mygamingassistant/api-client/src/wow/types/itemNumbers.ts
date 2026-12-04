import type { StatValues } from "../data/statKeys";
import type { WeaponStats } from "./compareItem";

/** The numbers of an item that scoring reads — what "edited by you" is measured on. */
export interface ItemNumbers {
  armor: number | null;
  weapon: WeaponStats | null;
  stats: StatValues;
}
