export interface RunSettings {
  readonly out: string;
  /** Plan only this member. */
  readonly member?: string;
  /** 0 = simulate on the calling thread. Default: one per core, less one. */
  readonly workers?: number;
  readonly iterations?: number;
  readonly rerunIterations?: number;
}
