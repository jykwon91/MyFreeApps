import type { WowIconFile } from "../../types/icons/wowIconFile";

let cached: Promise<WowIconFile> | null = null;

/** The item, spell and profession icon map, in its own chunk and loaded once (a failed load is tried again next time). */
export function loadWowIconFile(): Promise<WowIconFile> {
  if (!cached) {
    cached = import("./wowIcons.json").then((module) => module.default as WowIconFile);
    cached.catch(() => {
      cached = null;
    });
  }
  return cached;
}
