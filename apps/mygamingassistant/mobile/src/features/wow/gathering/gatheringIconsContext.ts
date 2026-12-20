import type { WowIconFile } from "@mygamingassistant/api-client/wow/types/icons/wowIconFile";
import { createContext, useContext } from "react";

/** The icon map, loaded once by the guide; null until it has (the icon slots show their glyph meanwhile). */
export const GatheringIconsContext = createContext<WowIconFile | null>(null);

export function useGatheringIcons(): WowIconFile | null {
  return useContext(GatheringIconsContext);
}
