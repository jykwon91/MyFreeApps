import type { WowPlatform } from "@/games/wow-forever/types/platform/wowPlatform";

let platform: WowPlatform | null = null;

/** Called once at startup, before anything renders. */
export function configureWowPlatform(next: WowPlatform): void {
  platform = next;
}

export function getWowPlatform(): WowPlatform {
  if (!platform) throw new Error("The WoW pages are not configured: call configureWowPlatform() at startup.");
  return platform;
}
