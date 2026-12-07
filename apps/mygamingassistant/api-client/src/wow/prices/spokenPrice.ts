import { COPPER_PER_GOLD, COPPER_PER_SILVER, roundedCost } from "../crafting/matPrices";

/** 12005 -> "1 gold 20 silver 5 copper": a screen reader says "g" and "s" as letters. */
export function spokenPrice(copper: number): string {
  const whole = Math.round(copper);
  if (whole <= 0) return "0 copper";
  const gold = Math.floor(whole / COPPER_PER_GOLD);
  const silver = Math.floor((whole % COPPER_PER_GOLD) / COPPER_PER_SILVER);
  const rest = whole % COPPER_PER_SILVER;
  const parts: string[] = [];
  if (gold) parts.push(`${gold} gold`);
  if (silver) parts.push(`${silver} silver`);
  if (rest) parts.push(`${rest} copper`);
  return parts.join(" ");
}

/** An expected cost as `formatCost` rounds it, spoken: "about 1 gold 20 silver". */
export function spokenCost(copper: number): string {
  return `about ${spokenPrice(roundedCost(copper))}`;
}
