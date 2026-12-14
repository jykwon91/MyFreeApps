/** One of `count` runs that split the members between them; `index` starts at 1. */
export interface Shard {
  readonly index: number;
  readonly count: number;
}
