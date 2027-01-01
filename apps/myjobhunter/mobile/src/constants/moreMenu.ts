import { type MoreMenuGroup, SUPPORT_MENU_ITEM } from "@platform/mobile";

export const MORE_MENU: readonly MoreMenuGroup[] = [
  {
    title: "Job search",
    items: [
      { label: "Analyze a job", screen: "/analyze" },
      { label: "Discovery", screen: "/discover" },
      { label: "Companies", screen: "/companies" },
      { label: "People", screen: "/people" },
    ],
  },
  {
    title: "Your materials",
    items: [
      { label: "Documents", screen: "/documents" },
      { label: "Resume", screen: "/resume" },
    ],
  },
  {
    title: "Account",
    items: [
      { label: "Security", screen: "/security" },
      SUPPORT_MENU_ITEM,
    ],
  },
];
