/** The worn piece an item would take the place of, and how the two differ. Pure. */
import { formatStatAmount, isStatKey, STAT_LABELS } from "../../data/statKeys";
import { withEquipStats } from "../../gear/withEquipStats";
import { weaponDps } from "../itemPages/describeItem";
import { lostSetBonuses } from "./wornGear";
import { characterSkills, unknownNeeds } from "../professions/skillRequirement";
import type { AdviceReplaces } from "../../types/advisor/adviceReplaces";
import type { AdviceStatChange } from "../../types/advisor/adviceStatChange";
import type { AdvisorInput } from "../../types/advisor/advisorInput";
import type { WornPiece } from "../../types/advisor/wornPiece";
import type { ClientItem } from "../../types/clientItem";
import type { WeaponStats } from "../../types/compareItem";

const dps = (w: WeaponStats) => (w.minDamage + w.maxDamage) / 2 / w.speed;
const signed = (n: number) => `${n > 0 ? "+" : ""}${Number(n.toFixed(2))}`;

function changes(input: AdvisorInput, item: ClientItem, worn: ClientItem): AdviceStatChange[] {
  const next = withEquipStats(item, input.gear.equipStats);
  const old = withEquipStats(worn, input.gear.equipStats);
  const keys = [...new Set([...Object.keys(next.stats), ...Object.keys(old.stats)])].filter(isStatKey);
  const stats = keys.flatMap((key) => {
    const delta = (next.stats[key] ?? 0) - (old.stats[key] ?? 0);
    return delta === 0 ? [] : [{ text: `${formatStatAmount(key, delta)} ${STAT_LABELS[key]}`, better: delta > 0 }];
  });
  const armor = (next.armor ?? 0) - (old.armor ?? 0);
  if (armor !== 0) stats.push({ text: `${signed(armor)} Armor`, better: armor > 0 });
  if (next.weapon && old.weapon && !next.damageUnknown && !old.damageUnknown) {
    stats.push({ text: `Weapon: ${weaponDps(old.weapon)} now, ${weaponDps(next.weapon)} with this`, better: dps(next.weapon) >= dps(old.weapon) });
  }
  return stats.sort((a, b) => Number(b.better) - Number(a.better));
}

/** The swap can't be called better or worse for sure when either side has an effect the score leaves out. */
function effectWarnings(input: AdvisorInput, item: ClientItem, worn: ClientItem | null): string[] {
  return [item, worn].flatMap((piece) =>
    piece && input.unscoredEffects.has(piece.id) ? [`${piece.name} has an effect the score doesn't count, so compare both in game.`] : [],
  );
}

/** What the item needs to be equipped, said when we can't tell whether the character has it. */
function requirementWarnings({ character, gear }: AdvisorInput, item: ClientItem): string[] {
  const needs = unknownNeeds(gear.facts.get(item.id)?.requires, characterSkills(character));
  return needs ? [`${needs} to equip.`] : [];
}

export function replacesFor(input: AdvisorInput, item: ClientItem, over: WornPiece, slotLabel: string): AdviceReplaces {
  const { worn, item: wornData } = over;
  const comparable = wornData !== null && over.score !== null;
  return {
    slotLabel,
    worn: worn ? { id: worn.item_id, name: worn.name } : null,
    changes: !worn ? [] : comparable ? changes(input, item, wornData) : null,
    warnings: [...requirementWarnings(input, item), ...lostSetBonuses(input, over, item.id), ...effectWarnings(input, item, wornData)],
  };
}
