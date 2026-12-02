import type { MoreMenuGroup } from "@platform/mobile";
import { SUPPORT_MENU_ITEM } from "./support";

export const MORE_MENU: readonly MoreMenuGroup[] = [
  {
    title: "Job search",
    items: [
      { label: "Analyze a job", webPath: "/analyze", screen: "/analyze" },
      { label: "Discovery", webPath: "/discover", screen: "/discover" },
      { label: "Companies", webPath: "/companies", screen: "/companies" },
    ],
  },
  {
    title: "Your materials",
    items: [
      { label: "Documents", webPath: "/documents", screen: "/documents" },
      { label: "Resume", webPath: "/resume", screen: "/resume" },
    ],
  },
  {
    title: "Account",
    items: [
      { label: "Security", webPath: "/security", screen: "/security" },
      SUPPORT_MENU_ITEM,
    ],
  },
];
