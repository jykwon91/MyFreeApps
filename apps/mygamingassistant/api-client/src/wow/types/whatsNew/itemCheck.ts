/** What `scripts.wow_verify` recorded when it compared the item facts with Blizzard's item API. */
export interface ItemCheck {
  apiBuild: string;
  /** The day of the check, `YYYY-MM-DD` (UTC). */
  verifiedOn: string;
  /** The item fields compared, as the generator names them ("itemLevel"). */
  fields: readonly string[];
  /** How many items were compared. */
  checked: number;
  /** How many of them the API has no record of. */
  notInApi: number;
  /** How many the API has but with a different value in a compared field. */
  differ: number;
}
