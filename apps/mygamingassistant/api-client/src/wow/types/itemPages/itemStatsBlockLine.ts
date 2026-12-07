export const ITEM_STATS_LINE = {
  name: "name",
  /** The bind line's place while the item's shard loads. */
  bindPending: "bindPending",
  plain: "plain",
  /** The slot on the left, the armor or weapon type (if any) on the right. */
  slot: "slot",
  muted: "muted",
  /** A green "Equip:" line. */
  equip: "equip",
  itemLevel: "itemLevel",
  vendorPrice: "vendorPrice",
} as const;
export type ItemStatsLineKind = (typeof ITEM_STATS_LINE)[keyof typeof ITEM_STATS_LINE];

/** One line of an item's tooltip block, in the game's order. */
export interface ItemStatsBlockLine {
  key: string;
  kind: ItemStatsLineKind;
  text: string;
  /** The right-hand text of a slot line. */
  right?: string;
}
