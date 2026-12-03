import type { UngettableKind } from "@/games/wow-forever/types/builds/ungettableKind";

/** A higher-ranked item left off the shopping list, and why. */
export interface PassedOver {
  name: string;
  why: UngettableKind;
}
