import { TAB_PILL_CLASS } from "@/constants/listTabs";

/** A list tab's classes: filled while selected. */
export function tabPillClass(selected: boolean): string {
  const tone = selected ? "border-primary bg-primary text-primary-foreground" : "bg-card text-foreground hover:bg-muted";
  return `${TAB_PILL_CLASS} ${tone} focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring`;
}

/** A tab's count badge: a small pill that reads against either tab colour. */
export function tabBadgeClass(selected: boolean): string {
  const tone = selected ? "bg-primary-foreground/20" : "bg-muted text-muted-foreground";
  return `ml-1 inline-flex min-w-[1.5rem] justify-center rounded-full px-1.5 text-xs font-medium ${tone}`;
}
