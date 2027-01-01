/**
 * The mocked specs, one or two per area of the app, for a pull request that changes nothing the
 * website is built from. Every other pull request, and nightly.yml, runs the whole suite. Prefer
 * small ones: each test takes about two seconds of CI.
 */
export const PR_LAYOUT_SPECS: readonly string[] = [
  // App shell, theme and the CS2 / Valorant library
  "theme-tokens.spec.ts",
  "stale-chunk-recovery.spec.ts",
  "map-clear-filters.spec.ts",
  "packages-pin-all.spec.ts",
  "compact-map-page.spec.ts",
  "sources-sync.spec.ts",
  // Raids and the Discord activity
  "raid-web.spec.ts",
  "discord-activity.spec.ts",
  // WoW Forever
  "wow-forever.spec.ts",
  "wow-forever-nav.spec.ts",
  "wow-forever-icons.spec.ts",
  "wow-forever-character-keeping.spec.ts",
  "wow-forever-builds.spec.ts",
  "wow-forever-gear.spec.ts",
  "wow-forever-item-page.spec.ts",
  "wow-forever-recipe-vendors.spec.ts",
  "wow-forever-auction-house-refresh.spec.ts",
  "wow-forever-guild-refresh.spec.ts",
  "wow-server-status.spec.ts",
  "wow-world-map-dungeons.spec.ts",
  "wow-world-map-layers.spec.ts",
];
