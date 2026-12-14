/**
 * The Forever client's items, in the shape the engine builds items from.
 *
 * The lowest layer: `itemData.ts` (patched) puts these under the captured items, so an id both
 * have is answered by the capture, unless the capture came out with no stats at all
 * (`fillEmptyCapture`). An item with a missing input is left out altogether, so the engine can't
 * resolve it; `CLIENT_ITEMS` says why.
 *
 * Imported by the vendored engine, so this file must not import anything from it.
 */
import data from '../../data/clientItems.json';
import type { ClientItem } from './ClientItem';
import type { ClientItemFile } from './ClientItemFile';

const FILE = data as unknown as ClientItemFile;
const ICON = 'inv_misc_questionmark';
const COLUMNS: readonly (keyof ClientItem)[] = [
  'id', 'name', 'quality', 'itemLevel', 'requiredLevel', 'inventoryType', 'subclass', 'classes',
  'armor', 'weapon', 'stats', 'resistances', 'effects', 'set', 'missing', 'notes',
];

if (FILE.columns.join() !== COLUMNS.join()) {
  throw new Error(`clientItems.json has columns ${FILE.columns.join()}, expected ${COLUMNS.join()}`);
}

export const CLIENT_ITEMS: ReadonlyMap<number, ClientItem> = new Map(
  FILE.items.map((row) => {
    const item = Object.fromEntries(COLUMNS.map((column, i) => [column, row[i]])) as unknown as ClientItem;
    return [item.id, item];
  }),
);

export interface ClientSet {
  readonly name: string;
  /** pieces, text */
  readonly bonuses: readonly (readonly [number, string])[];
}

/** Every item set the client knows, by id. */
export const CLIENT_SETS: ReadonlyMap<number, ClientSet> = new Map(
  Object.entries(FILE.sets).map(([id, set]) => [Number(id), set as unknown as ClientSet]),
);

/** The client's set id for an item, or undefined when it is in none or the client doesn't know it. */
export function clientSetOf(itemId: number): number | undefined {
  return CLIENT_ITEMS.get(itemId)?.set || undefined;
}

export function setLines(setId: number) {
  if (!setId) return [];
  const set = FILE.sets[setId];
  if (!set) throw new Error(`clientItems.json has no set ${setId}`);
  return set.bonuses.map(([pieces, text]) => ({ kind: 'Set', text: `(${pieces}) ${text}` }));
}

/** The item as the engine's item files hold it. */
export function toRawItem(item: ClientItem) {
  const [minDamage, maxDamage, speed, dps] = item.weapon ?? [0, 0, 0, 0];
  const classes = item.classes?.map((name) => name[0].toUpperCase() + name.slice(1));
  return {
    id: item.id,
    name: item.name,
    quality: item.quality,
    icon: ICON,
    source: FILE.source,
    itemLevel: item.itemLevel,
    inventoryType: item.inventoryType,
    subclass: item.subclass,
    armor: item.armor,
    weapon: item.weapon ? { minDamage, maxDamage, speed, dps } : null,
    stats: item.stats,
    resistances: item.resistances,
    effects: [...item.effects.map(([kind, text]) => ({ kind, text })), ...setLines(item.set)],
    tooltip: classes ? `${item.name}\nClasses: ${classes.join(', ')}` : item.name,
  };
}

export const CLIENT_RAW_ITEMS = [...CLIENT_ITEMS.values()]
  .filter((item) => item.missing.length === 0)
  .map(toRawItem);

interface Capture {
  readonly id: number;
  readonly stats: Readonly<Record<string, number>>;
  readonly resistances: Readonly<Record<string, number>>;
  readonly effects: readonly { readonly kind: string; readonly text: string }[];
}

/**
 * Some captured items (tier sets among them) hold armor and set lines and nothing the piece itself
 * grants, while the client has its stats. That is a missed capture rather than a second opinion,
 * so the client fills it; everything the capture does state is kept.
 */
export function fillEmptyCapture<T extends Capture>(captured: T): T {
  const stated =
    Object.keys(captured.stats).length > 0 ||
    captured.effects.some((effect) => effect.kind !== 'Set' && effect.kind !== 'Stat');
  const client = CLIENT_ITEMS.get(captured.id);
  if (stated || !client || client.missing.length > 0) return captured;
  const raw = toRawItem(client);
  return {
    ...captured,
    stats: raw.stats,
    resistances: raw.resistances,
    effects: [
      ...raw.effects.filter((effect) => effect.kind !== 'Set'),
      ...captured.effects.filter((effect) => effect.kind === 'Set'),
    ],
  };
}
