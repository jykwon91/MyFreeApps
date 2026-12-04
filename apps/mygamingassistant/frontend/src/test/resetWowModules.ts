import type { WowPlatform } from "@mygamingassistant/api-client/wow/types/platform/wowPlatform";
import { vi } from "vitest";

/** `vi.resetModules()`, then the website's platform again (with a test's own members over it): the fresh copy of the WoW modules starts with none. */
export async function resetWowModules(overrides: Partial<WowPlatform> = {}): Promise<void> {
  vi.resetModules();
  const { configureWowPlatform } = await import("@mygamingassistant/api-client/wow/lib/platform/wowPlatform");
  const { webPlatform } = await import("@/games/wow-forever/web/webPlatform");
  configureWowPlatform({ ...webPlatform, ...overrides });
}
