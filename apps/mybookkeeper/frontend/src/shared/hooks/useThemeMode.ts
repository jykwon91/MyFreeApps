import { useSyncExternalStore } from "react";
import type { CalendarThemeMode } from "@mybookkeeper/api-client/types/calendar/calendar-theme-mode";

function subscribe(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);
  observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });
  return () => observer.disconnect();
}

function isDark(): boolean {
  return document.documentElement.classList.contains("dark");
}

/** The theme the page is in now, following the `dark` class on the root element. */
export function useThemeMode(): CalendarThemeMode {
  return useSyncExternalStore(subscribe, isDark) ? "dark" : "light";
}
