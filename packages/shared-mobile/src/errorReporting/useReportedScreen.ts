import { useSegments } from "expo-router";
import { useEffect } from "react";
import { screenOfSegments } from "../utils/screenOfSegments";
import { setReportedScreen } from "./errorReporter";

/** Tells error reports which screen is showing, as its route pattern. Call once, in the root layout. */
export function useReportedScreen(): void {
  const screen = screenOfSegments(useSegments());
  useEffect(() => {
    setReportedScreen(screen);
  }, [screen]);
}
