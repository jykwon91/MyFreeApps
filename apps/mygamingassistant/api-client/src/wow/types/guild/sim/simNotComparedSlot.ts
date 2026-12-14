import type { SimNotComparedCraft } from "./simNotComparedCraft";

/** The crafts not compared for a slot that has no card to name them on. */
export interface SimNotComparedSlot {
  label: string;
  crafts: SimNotComparedCraft[];
}
