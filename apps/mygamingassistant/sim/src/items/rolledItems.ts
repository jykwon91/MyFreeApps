/**
 * Items with rolled stats (a random suffix), built per member from the armory's lines.
 *
 * The client holds the base item (its slot, weapon damage, armor type, procs); the armory says what
 * this copy rolled. The item gets an id from its content (`ROLLED_ITEM_ID_BASE`), so a profile that
 * names it always means the same item, and is added to the engine's items in every thread that
 * simulates it: where the member's profile is built, and in each job (`SimJob.rolledItems`).
 */
import { createHash } from 'node:crypto';
import type { Equipment } from '../../vendor/simforever/src/game/items/Item';
import { addRolledItem, type RawItem } from '../../vendor/simforever/src/game/items/itemData';
import { PLAIN_STAT_LINE, ROLLED_ITEM_HASH_DIGITS, ROLLED_ITEM_ID_BASE, ROLLED_STAT_REASONS } from '../config/rolledItems';
import { canonicalJson } from '../runner/canonicalJson';
import type { ClientItem } from './ClientItem';
import { CLIENT_ITEMS, toRawItem } from './clientItems';
import { readArmoryStats } from './readArmoryStats';
import type { Mapped } from '../types/Mapped';
import type { SimItem } from '../types/SimItem';

const added = new Map<number, { readonly item: RawItem; readonly text: string }>();

/** Whether the client leaves this item's stats to a roll, and nothing else out. */
export function isRolled(client: ClientItem): boolean {
  return client.missing.length > 0 && client.missing.every((reason) => ROLLED_STAT_REASONS.has(reason));
}

/** The member's copy of a rolled item, or why it can't be read. */
export function rolledItem(item: SimItem, client: ClientItem): Mapped<RawItem | undefined> {
  const fail = (reason: string) => ({ value: undefined, reasons: [`${item.name} (item ${item.item_id}): ${reason}`] });
  if (!item.name.startsWith(`${client.name} `)) return fail(`the name is not the client's ${client.name} with a suffix`);
  const read = readArmoryStats(item.armor, item.stats);
  if (read.unread.length > 0) return fail(`the sim can't read the armory's ${read.unread.map((line) => `"${line}"`).join(', ')}`);

  const lacking = [
    ...Object.entries(client.stats).filter(([stat, amount]) => (read.stats[stat] ?? 0) < amount),
    ...Object.entries(client.resistances).filter(([school, amount]) => (read.resistances[school] ?? 0) < amount),
  ];
  if (lacking.length > 0) {
    return fail(`the armory's lines lack the item's own ${lacking.map(([name, amount]) => `${amount} ${name}`).join(', ')}`);
  }

  const base = toRawItem(client);
  const { id: _id, ...content } = {
    ...base,
    name: item.name,
    armor: read.armor,
    stats: read.stats,
    resistances: read.resistances,
    effects: [
      ...base.effects.filter((effect) => !(effect.kind === 'Equip' && PLAIN_STAT_LINE.test(effect.text))),
      ...read.lines.map((text) => ({ kind: 'Equip', text })),
    ],
    tooltip: base.tooltip.replace(client.name, item.name),
  };
  const hash = createHash('sha256').update(canonicalJson(content)).digest('hex');
  const id = ROLLED_ITEM_ID_BASE + Number.parseInt(hash.slice(0, ROLLED_ITEM_HASH_DIGITS), 16);
  return { value: { id, ...content }, reasons: [] };
}

/** Makes rolled items resolvable here. Adding the same item twice is a no-op; another under its id throws. */
export function addRolledItems(items: readonly RawItem[]): void {
  for (const item of items) {
    const text = canonicalJson(item);
    const known = added.get(item.id);
    if (known?.text === text) continue;
    if (known) throw new Error(`rolled item ${item.id} is two different items`);
    addRolledItem(item);
    added.set(item.id, { item, text });
  }
}

/** The rolled items the equipment names, for a job to add in its own thread. */
export function rolledItemsIn(equipment: Equipment): RawItem[] {
  return Object.values(equipment).flatMap((equipped) => {
    const rolled = equipped && added.get(equipped.itemId);
    return rolled ? [rolled.item] : [];
  });
}

/** The client's row for an item the sim can only build from the armory, if this is one. */
export function rolledClientItem(itemId: number): ClientItem | undefined {
  const client = CLIENT_ITEMS.get(itemId);
  return client && isRolled(client) ? client : undefined;
}
