import type { MoreMenuGroup } from "@platform/mobile";
import { SUPPORT_MENU_ITEM } from "./support";

export const SETTINGS_MENU: readonly MoreMenuGroup[] = [
  {
    title: "Account",
    items: [
      { label: "Security", webPath: "/security", screen: "/security" },
      SUPPORT_MENU_ITEM,
    ],
  },
];
