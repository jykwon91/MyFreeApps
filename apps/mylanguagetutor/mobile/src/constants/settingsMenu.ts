import { type MoreMenuGroup, SUPPORT_MENU_ITEM } from "@platform/mobile";

export const SETTINGS_MENU: readonly MoreMenuGroup[] = [
  {
    title: "Account",
    items: [
      { label: "Security", webPath: "/security", screen: "/security" },
      SUPPORT_MENU_ITEM,
    ],
  },
];
