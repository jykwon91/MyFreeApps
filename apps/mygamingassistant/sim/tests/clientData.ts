import { ITEMS, ITEMS_BY_ID } from '../vendor/simforever/src/game/items/itemData';
import { CLIENT_ITEMS } from '../src/items/clientItems';

/** Ids the captured item files hold (the benchmark gear is numbered from 9,500,000). */
export const CAPTURED_IDS: ReadonlySet<number> = new Set(ITEMS.filter((item) => item.id < 9_500_000).map((i) => i.id));

export const ALL_IDS: readonly number[] = [...new Set([...CLIENT_ITEMS.keys(), ...CAPTURED_IDS])].sort((a, b) => a - b);

export const isResolvable = (id: number): boolean => ITEMS_BY_ID.has(id);

