import { useWowIconFile } from "@mygamingassistant/api-client/wow/hooks/useWowIconFile";
import type { ReactNode } from "react";
import { WowIconFileContext } from "./wowIconFileContext";

/** Loads the icon map once when its screen opens and hands it to every icon below, so the route files never import the big file. */
export default function WowIconFileProvider({ children }: { children: ReactNode }) {
  const icons = useWowIconFile();
  return <WowIconFileContext.Provider value={icons.status === "ready" ? icons.data : null}>{children}</WowIconFileContext.Provider>;
}
