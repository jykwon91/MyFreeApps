import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { createContext, useContext } from "react";

/** The icon map, loaded once by the screen that provides it; null until it has (the icon slots show their glyph meanwhile). */
export const WowIconFileContext = createContext<WowIconFile | null>(null);

export function useWowIconFileContext(): WowIconFile | null {
  return useContext(WowIconFileContext);
}
