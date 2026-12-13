/** When a craft's cooldown ends, as the MGA Professions addon saw it. Both are Unix seconds. */
export interface CooldownReading {
  readyAt: number;
  seenAt: number;
}
