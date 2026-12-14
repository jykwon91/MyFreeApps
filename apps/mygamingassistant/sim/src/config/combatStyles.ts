import type { CombatStyleId } from '../../vendor/simforever/src/game/character/ids';
import type { EquipmentSlot } from '../../vendor/simforever/src/game/items/Item';

type SlotSets = readonly (readonly EquipmentSlot[])[];

const HELD: SlotSets = [['twoHand'], ['mainHand']];

/** What a style can't be without: any one of these sets of slots. */
export const REQUIRED_SLOTS_BY_STYLE: Readonly<Record<CombatStyleId, SlotSets>> = {
  two_hander: [['twoHand']],
  one_hand_shield: [['mainHand', 'shield']],
  dual_wield: [['mainHand', 'offHand']],
  ranged: [['ranged']],
  caster: HELD,
  moonkin: HELD,
  tree: HELD,
  bear: HELD,
  cat: HELD,
};
