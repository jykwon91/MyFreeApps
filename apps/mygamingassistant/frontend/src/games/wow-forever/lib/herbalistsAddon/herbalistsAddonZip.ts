import { HERBALISTS_ADDON_FILES, HERBALISTS_ADDON_FOLDER } from "@/games/wow-forever/data/herbalistsAddon/herbalistsAddonFiles";
import { zipAddonFolder } from "@/games/wow-forever/lib/addons/zipAddonFolder";

/** The MGA Herbalists addon folder, zipped. Unzips straight into `Interface\AddOns`. */
export function herbalistsAddonZip(): Uint8Array {
  return zipAddonFolder(HERBALISTS_ADDON_FOLDER, HERBALISTS_ADDON_FILES);
}
