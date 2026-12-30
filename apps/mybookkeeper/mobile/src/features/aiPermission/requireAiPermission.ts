import { router } from "expo-router";
import { hasAiPermission } from "./aiPermission";

/**
 * True when this person has said yes to sending their data to Claude. Otherwise opens the
 * permission screen and returns false, so the caller sends nothing and the tap does nothing more.
 */
export function requireAiPermission(): boolean {
  if (hasAiPermission()) return true;
  router.push("/ai-permission");
  return false;
}

/** Runs `action` only with permission; without it the permission screen opens instead. */
export function whenAiPermitted(action: () => void): void {
  if (requireAiPermission()) action();
}
