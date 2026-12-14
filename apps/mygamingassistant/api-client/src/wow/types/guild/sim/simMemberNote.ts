import type { SimNotComparedSlot } from "./simNotComparedSlot";
import type { SimQuickReason } from "./simQuickReason";

export type SimMemberNote =
  | { slug: string; kind: "quick"; reason: SimQuickReason }
  /** Simulated, but these crafts were judged without one of their effects. */
  | { slug: string; kind: "uncounted"; names: string[] }
  /** Simulated, but the sim can't run these, for slots that have no card. */
  | { slug: string; kind: "notCompared"; slots: SimNotComparedSlot[] };
