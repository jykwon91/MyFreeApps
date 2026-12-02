import { COMPANION_GAMES, WOW_FOREVER_SLUG } from "@mygamingassistant/api-client/constants/companionGames";
import type { MoreMenuGroup } from "@platform/mobile";
import { SUPPORT_MENU_ITEM } from "./support";
import { companionGameMenu } from "../utils/companionGameMenu";

/** Every WoW Forever page the website's menu lists, built from the same registry, each opening the website. */
export const WOW_FOREVER_MENU: readonly MoreMenuGroup[] = companionGameMenu(COMPANION_GAMES[WOW_FOREVER_SLUG], "WoW Forever");

export const SUPPORT_MENU: MoreMenuGroup = {
  title: "MyFreeApps",
  items: [SUPPORT_MENU_ITEM],
};

export const MORE_MENU: readonly MoreMenuGroup[] = [...WOW_FOREVER_MENU, SUPPORT_MENU];
