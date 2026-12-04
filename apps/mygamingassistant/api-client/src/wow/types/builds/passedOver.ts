import type { UngettableKind } from "./ungettableKind";

/** A higher-ranked item left off the shopping list, and why. */
export interface PassedOver {
  name: string;
  why: UngettableKind;
}
