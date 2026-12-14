/** Why a level-60 member keeps quick picks while others are simulated. */
export type SimQuickReason =
  | { kind: "noResults" }
  | { kind: "wornEffect"; name: string; more: number }
  | { kind: "ability"; name: string; more: number };
