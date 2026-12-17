import { showSuccess } from "@platform/ui";
import { HERBALISTS_ADDON_ZIP_NAME } from "@/games/wow-forever/data/herbalistsAddon/herbalistsAddonFiles";
import { herbalistsAddonZip } from "@/games/wow-forever/lib/herbalistsAddon/herbalistsAddonZip";
import { downloadZip } from "@/lib/downloadBlob";

/** Saves MGAHerbalists.zip and says how to install it. */
export function downloadHerbalistsAddon(): void {
  downloadZip(herbalistsAddonZip(), HERBALISTS_ADDON_ZIP_NAME);
  showSuccess("MGA Herbalists is downloading. Unzip it into your AddOns folder.");
}
