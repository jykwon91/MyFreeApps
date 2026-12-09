/** What this browser last packed into the addon: when, and each packed list's `updatedAt` then (by list id). */
export interface PackedBisLists {
  packedAt: number;
  lists: Readonly<Record<string, number>>;
}
