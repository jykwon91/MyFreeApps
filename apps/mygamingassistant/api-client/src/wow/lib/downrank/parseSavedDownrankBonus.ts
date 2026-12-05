import { MAX_DOWNRANK_BONUS } from "../../data/downrank/downrankConfig";
import type { SavedDownrankBonus } from "../../types/downrank/savedDownrankBonus";

function isBonus(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= MAX_DOWNRANK_BONUS;
}

/** A stored value's still-valid bonuses, else null. */
export function parseSavedDownrankBonus(raw: unknown): SavedDownrankBonus | null {
  if (typeof raw !== "object" || raw === null) return null;
  const { heal, damage } = raw as Record<string, unknown>;
  const saved: SavedDownrankBonus = {};
  if (isBonus(heal)) saved.heal = heal;
  if (isBonus(damage)) saved.damage = damage;
  return saved;
}
