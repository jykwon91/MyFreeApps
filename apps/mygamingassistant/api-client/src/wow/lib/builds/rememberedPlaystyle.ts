import { BUILDS_STYLE_STORAGE_KEY } from "../../data/builds/playstyles";
import type { PlaystyleId } from "../../types/builds/playstyleId";
import { readStored, writeStored } from "../platform/deviceStorage";

/** The playstyle last used on the builds page, as saved (any text: the page checks it against the class's choices). */
export function readRememberedPlaystyle(): string | null {
  return readStored<string | null>(BUILDS_STYLE_STORAGE_KEY, (raw) => (typeof raw === "string" ? raw : null), null);
}

export function rememberPlaystyle(id: PlaystyleId): void {
  writeStored(BUILDS_STYLE_STORAGE_KEY, id);
}
