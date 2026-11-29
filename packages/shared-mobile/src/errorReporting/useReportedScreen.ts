import { usePathname } from "expo-router";
import { useEffect } from "react";
import { setReportedScreen } from "./errorReporter";

/** Tells error reports which screen is showing. Call once, in the root layout. */
export function useReportedScreen(): void {
  const pathname = usePathname();
  useEffect(() => {
    setReportedScreen(pathname);
  }, [pathname]);
}
