import { vi } from "vitest";

/** `vi.resetModules()`, then the website's platform again: the fresh copy of the WoW modules starts with none. */
export async function resetWowModules(): Promise<void> {
  vi.resetModules();
  const { configureWowPlatform } = await import("@mygamingassistant/api-client/wow/lib/platform/wowPlatform");
  const { webPlatform } = await import("@/games/wow-forever/web/webPlatform");
  configureWowPlatform(webPlatform);
}
