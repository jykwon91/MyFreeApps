import { getWowPlatform } from "@/games/wow-forever/lib/platform/wowPlatform";

/** "Try again" for data loaded with `import()`: a failed module import is remembered and never fetched again, so only a fresh start retries it. */
export function reloadApp(): void {
  getWowPlatform().reloadApp();
}
