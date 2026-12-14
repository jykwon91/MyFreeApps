import type { Shard } from '../types/planner/Shard';

/** `2/8` is the second of eight. */
export function parseShard(text: string): Shard {
  const [index, count] = /^\d+\/\d+$/.test(text) ? text.split('/').map(Number) : [0, 0];
  if (index < 1 || index > count) throw new Error(`--shard ${text} is not <index>/<count>`);
  return { index, count };
}
