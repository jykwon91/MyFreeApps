import type { CraftableEnchant } from './CraftableEnchant';
import type { CraftableItem } from './CraftableItem';
import type { Unsimulatable } from './Unsimulatable';

export interface Craftables {
  readonly items: readonly CraftableItem[];
  readonly enchants: readonly CraftableEnchant[];
  readonly unsimulatable: readonly Unsimulatable[];
}
