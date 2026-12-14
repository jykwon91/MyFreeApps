import type { CraftableEnchant } from './CraftableEnchant';
import type { CraftableItem } from './CraftableItem';
import type { UnsimulatableCraft } from './UnsimulatableCraft';

export interface Craftables {
  readonly items: readonly CraftableItem[];
  readonly enchants: readonly CraftableEnchant[];
  readonly unsimulatable: readonly UnsimulatableCraft[];
}
