/** What the server already holds for one member. */
export interface CacheMember {
  readonly slug: string;
  readonly baseline_key: string;
  readonly result_keys: readonly string[];
}
