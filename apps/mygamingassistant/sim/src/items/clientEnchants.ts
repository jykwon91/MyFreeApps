/**
 * The Forever client's permanent enchants, keyed by the name the armory shows.
 *
 * `itemData.ts` (patched) builds an engine enchant from each one that has no missing input, the way
 * it builds an item from its effect lines. Imported by the vendored engine, so this file must not
 * import anything from it.
 */
import data from '../../data/clientEnchants.json';
import type { ClientEnchant } from './ClientEnchant';
import type { ClientEnchantFile } from './ClientEnchantFile';

const FILE = data as unknown as ClientEnchantFile;
const COLUMNS: readonly (keyof ClientEnchant)[] = ['id', 'name', 'effects', 'missing', 'notes', 'spells', 'fits'];

if (FILE.columns.join() !== COLUMNS.join()) {
  throw new Error(`clientEnchants.json has columns ${FILE.columns.join()}, expected ${COLUMNS.join()}`);
}

export const CLIENT_ENCHANT_SOURCE = FILE.source;

export const CLIENT_ENCHANTS: readonly ClientEnchant[] = FILE.enchants.map(
  (row) => Object.fromEntries(COLUMNS.map((column, i) => [column, row[i]])) as unknown as ClientEnchant,
);

/** The client's enchant each spell applies (a recipe, an armor kit...). */
export const CLIENT_ENCHANT_BY_SPELL: ReadonlyMap<number, ClientEnchant> = new Map(
  CLIENT_ENCHANTS.flatMap((enchant) => enchant.spells.map((spell) => [spell, enchant] as const)),
);

/** The client's enchants by the name the armory shows; one name can be several rows. */
export const CLIENT_ENCHANTS_BY_NAME: ReadonlyMap<string, readonly ClientEnchant[]> = CLIENT_ENCHANTS.reduce(
  (byName, enchant) => byName.set(enchant.name, [...(byName.get(enchant.name) ?? []), enchant]),
  new Map<string, ClientEnchant[]>(),
);
