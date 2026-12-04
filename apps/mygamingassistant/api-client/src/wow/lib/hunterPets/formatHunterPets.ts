import { HUNTER_PETS_COPY } from "../../data/hunterPets/hunterPetsCopy";
import type { HunterFamily } from "../../types/hunterPets/hunterFamily";
import type { TamableBeast } from "../../types/hunterPets/tamableBeast";

/** "12", "12 to 14" or "" when the level isn't known. */
export function formatLevelRange(beast: Pick<TamableBeast, "minLevel" | "maxLevel">): string {
  if (beast.minLevel === null || beast.maxLevel === null) return "";
  return beast.minLevel === beast.maxLevel ? String(beast.minLevel) : `${beast.minLevel} to ${beast.maxLevel}`;
}

/** "2.0 s" or "" when the speed isn't known. */
export function formatAttackSpeed(seconds: number | null): string {
  return seconds === null ? "" : `${seconds.toFixed(1)} s`;
}

/** "+5%", "-10%" or "0%". */
export function formatSignedPercent(value: number): string {
  if (value > 0) return `+${value}%`;
  return value < 0 ? `${value}%` : "0%";
}

/** "Damage +10% · Armor 0% · Health -2%": the family's modifiers. */
export function familyModifierLine(family: Pick<HunterFamily, "damage" | "armor" | "health">): string {
  return [
    `${HUNTER_PETS_COPY.damage} ${formatSignedPercent(family.damage)}`,
    `${HUNTER_PETS_COPY.armor} ${formatSignedPercent(family.armor)}`,
    `${HUNTER_PETS_COPY.health} ${formatSignedPercent(family.health)}`,
  ].join(" · ");
}

/** "Cat · level 30 to 31 · attacks every 1.5 s", leaving out what isn't known; pass no family name to leave it out. */
export function beastDetailLine(beast: Pick<TamableBeast, "minLevel" | "maxLevel" | "attackSeconds">, familyName: string | null): string {
  const level = formatLevelRange(beast);
  const speed = formatAttackSpeed(beast.attackSeconds);
  return [familyName ?? "", level ? HUNTER_PETS_COPY.level(level) : "", speed ? HUNTER_PETS_COPY.attacksEvery(speed) : ""]
    .filter(Boolean)
    .join(" · ");
}

/** Nothing about where or what level this beast is has been found yet. */
export function areBeastDetailsUnknown(beast: Pick<TamableBeast, "minLevel" | "maxLevel" | "attackSeconds" | "zones">): boolean {
  return !formatLevelRange(beast) && beast.attackSeconds === null && beast.zones.length === 0;
}
