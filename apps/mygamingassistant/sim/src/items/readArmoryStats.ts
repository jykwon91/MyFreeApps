import {
  ARMORY_ARMOR,
  ARMORY_BONUS_ARMOR,
  ARMORY_PRIMARY_STAT,
  ARMORY_RESISTANCE,
  ARMORY_STAT_LINES,
} from '../config/armoryStatLines';
import type { ArmoryStats } from '../types/ArmoryStats';

const add = (into: Record<string, number>, key: string, amount: number) => {
  into[key] = (into[key] ?? 0) + amount;
};

/** The armory's armor line and stat lines, read into the item file's fields. */
export function readArmoryStats(armorLine: string | null, statLines: readonly string[]): ArmoryStats {
  const stats: Record<string, number> = {};
  const resistances: Record<string, number> = {};
  const lines: string[] = [];
  const unread: string[] = [];
  let armor: number | null = null;

  if (armorLine !== null) {
    const match = ARMORY_ARMOR.exec(armorLine);
    if (match) armor = Number(match[1].replaceAll(',', ''));
    else unread.push(armorLine);
  }
  for (const text of statLines) {
    const primary = ARMORY_PRIMARY_STAT.exec(text);
    const resistance = ARMORY_RESISTANCE.exec(text);
    const bonusArmor = ARMORY_BONUS_ARMOR.exec(text);
    const worded = ARMORY_STAT_LINES.find(([pattern]) => pattern.test(text));
    if (primary) add(stats, primary[2].toLowerCase(), Number(primary[1]));
    else if (resistance) add(resistances, resistance[2].toLowerCase(), Number(resistance[1]));
    else if (bonusArmor) armor = (armor ?? 0) + Number(bonusArmor[1]);
    else if (worded) lines.push(text.replace(worded[0], worded[1]));
    else unread.push(text);
  }
  return { armor, stats, resistances, lines, unread };
}
