/** One value per iteration, in iteration order. */
export interface Samples {
  readonly dps: readonly number[];
  readonly tps: readonly number[];
  readonly hps: readonly number[];
  readonly deaths: readonly number[];
  readonly damageTaken: readonly number[];
}
