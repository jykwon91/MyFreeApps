import { useOpenWebsite } from "@platform/mobile";
import type { WebPath } from "@platform/mobile";
import { useRouter } from "expo-router";
import { useEffect } from "react";
import { WEB_BASE_URL } from "../constants/api";

/** A companion game has no maps here: leave this screen for the games tab and open the game's website page instead. */
export function useCompanionHandoff(path: WebPath | null): void {
  const router = useRouter();
  const openWebsite = useOpenWebsite();
  useEffect(() => {
    if (!path) return;
    router.replace("/");
    void openWebsite(WEB_BASE_URL, path);
  }, [path, router, openWebsite]);
}
