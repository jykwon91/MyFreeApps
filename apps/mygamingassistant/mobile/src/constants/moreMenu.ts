import type { MoreMenuGroup } from "@platform/mobile";

const WOW = "/wow-forever";

/**
 * Every WoW Forever page the website's menu lists, grouped as it groups them (frontend/src/games/registry.ts), each
 * opening the website until the app has its own screen. moreMenu.test.tsx fails when the two drift apart.
 */
export const WOW_FOREVER_MENU: readonly MoreMenuGroup[] = [
  {
    title: "WoW Forever · You",
    items: [
      { label: "topdeadcenter", webPath: `${WOW}/topdeadcenter` },
      { label: "Your character", webPath: `${WOW}/character` },
      { label: "Legacy planner", webPath: `${WOW}/legacy` },
    ],
  },
  {
    title: "WoW Forever · Start here",
    items: [
      { label: "Overview", webPath: WOW },
      { label: "World Map", webPath: `${WOW}/map` },
      { label: "Ask", webPath: `${WOW}/ask` },
    ],
  },
  {
    title: "WoW Forever · World",
    items: [
      { label: "Quests", webPath: `${WOW}/quests` },
      { label: "Dungeons", webPath: `${WOW}/dungeons` },
      { label: "Rares", webPath: `${WOW}/rares` },
      { label: "Library books", webPath: `${WOW}/library` },
    ],
  },
  {
    title: "WoW Forever · Class",
    items: [
      { label: "Trainers", webPath: `${WOW}/trainers` },
      { label: "Talents", webPath: `${WOW}/talents` },
      { label: "Spellbook", webPath: `${WOW}/spellbook` },
      { label: "Classes", webPath: `${WOW}/classes` },
      { label: "Macros", webPath: `${WOW}/macros` },
      { label: "Downrank calculator", webPath: `${WOW}/downrank` },
      { label: "Hunter pets", webPath: `${WOW}/hunter-pets` },
      { label: "Races", webPath: `${WOW}/races` },
    ],
  },
  {
    title: "WoW Forever · Gear",
    items: [
      { label: "Best gear", webPath: `${WOW}/gear` },
      { label: "Item Compare", webPath: `${WOW}/compare` },
      { label: "Items", webPath: `${WOW}/items` },
    ],
  },
  {
    title: "WoW Forever · Gold & crafting",
    items: [
      { label: "Auction house prices", webPath: `${WOW}/auction-house` },
      { label: "Crafting writs", webPath: `${WOW}/writs` },
      { label: "Waylaid crates", webPath: `${WOW}/crates` },
      { label: "Professions", webPath: `${WOW}/professions` },
      { label: "Recipes", webPath: `${WOW}/recipes` },
      { label: "Drop-only recipes", webPath: `${WOW}/recipe-drops` },
      { label: "Goal planner", webPath: `${WOW}/goal-planner` },
      { label: "Making gold", webPath: `${WOW}/gold` },
      { label: "What should I eat?", webPath: `${WOW}/food` },
    ],
  },
  {
    title: "WoW Forever · Realm",
    items: [
      { label: "Server status", webPath: `${WOW}/server-status` },
      { label: "Changes vs Classic", webPath: `${WOW}/changes` },
      { label: "Suggest a feature", webPath: `${WOW}/suggest` },
    ],
  },
];

export const SUPPORT_MENU: MoreMenuGroup = {
  title: "MyFreeApps",
  items: [{ label: "Support MyFreeApps", webPath: "/support-myfreeapps" }],
};

export const MORE_MENU: readonly MoreMenuGroup[] = [...WOW_FOREVER_MENU, SUPPORT_MENU];
