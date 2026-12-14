import type { SimQuickReason } from "./simQuickReason";

export type SimMemberNote =
  | { slug: string; kind: "quick"; reason: SimQuickReason }
  /** Simulated, but these crafts were judged without one of their effects. */
  | { slug: string; kind: "uncounted"; names: string[] };
