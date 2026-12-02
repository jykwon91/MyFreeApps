/** Zone-name prefixes that sort first on the lineup boards, in display order. */
export const ZONE_ORDER_PREFIXES: readonly string[] = [
  "a site", "a-site", "a_site",
  "b site", "b-site", "b_site",
  "mid",
];

/** Within-zone side ordering: the first side, the second, then both. */
export const SIDE_ORDER: Readonly<Record<string, number>> = {
  side_a: 0,
  side_b: 1,
  any: 2,
};

/** Where a utility or side that the tables above don't know sorts: after every one they do. */
export const UNKNOWN_SORT_ORDER = 99;

export const UNKNOWN_ZONE_NAME = "Unknown Zone";
export const UNKNOWN_ZONE_SLUG = "unknown";
