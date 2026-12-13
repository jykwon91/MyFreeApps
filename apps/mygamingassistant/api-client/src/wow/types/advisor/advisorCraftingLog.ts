import type { CooldownReading } from "./cooldownReading";

/** What the player's MGA Professions file says. Kept on this device only. */
export interface AdvisorCraftingLog {
  savedAt: number;
  /** Recipe spells the addon has seen in a profession window. */
  known: number[];
  /** Character name (lower case) → recipe spell → reading. */
  cooldowns: Record<string, Record<string, CooldownReading>>;
}
