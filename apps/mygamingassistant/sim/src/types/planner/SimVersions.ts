/** Everything besides the job itself that decides a result. */
export interface SimVersions {
  readonly simforeverCommit: string;
  readonly packageVersion: string;
  /** The client items and the engine's item, talent and ability data. */
  readonly itemDataHash: string;
  /** Our source and the engine's, patches and enchant tables included: neither version above changes with those. */
  readonly codeHash: string;
}
