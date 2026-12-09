import { useState } from "react";
import { showError, showSuccess } from "@platform/ui";
import { PACKED_BIS_LISTS_STORAGE_KEY } from "@mygamingassistant/api-client/wow/data/dungeonQuestsAddon/bisAddonConfig";
import { bisListsLua } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/bisListsLua";
import { loadBisAddonLists } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/loadBisAddonLists";
import { packedDayText } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/packedDayText";
import { parsePackedBisLists } from "@mygamingassistant/api-client/wow/lib/dungeonQuestsAddon/parsePackedBisLists";
import { readStored, writeStored } from "@mygamingassistant/api-client/wow/lib/platform/deviceStorage";
import type { BisList } from "@mygamingassistant/api-client/wow/types/bisLists/bisList";
import type { PackedBisLists } from "@mygamingassistant/api-client/wow/types/dungeonQuestsAddon/packedBisLists";
import { DUNGEON_QUESTS_ADDON_ZIP_NAME } from "@/games/wow-forever/data/dungeonQuestsAddon/dungeonQuestsAddonFiles";
import { dungeonQuestsAddonZip } from "@/games/wow-forever/lib/dungeonQuestsAddon/dungeonQuestsAddonZip";
import { downloadZip } from "@/lib/downloadBlob";

function downloadingText(count: number): string {
  if (count === 0) return "MGA Dungeon Quests is downloading. Unzip it into your AddOns folder.";
  const lists = count === 1 ? "1 BiS list" : `${count} BiS lists`;
  return `MGA Dungeon Quests is downloading with ${lists}. Unzip it into your AddOns folder.`;
}

/**
 * Downloads MGA Dungeon Quests with these BiS lists packed in (each item's page is loaded for where to get
 * it), and remembers what this browser packed, so the card can say when a list has changed since.
 */
export function useDownloadDungeonQuestsAddon(): {
  download: (lists: readonly BisList[]) => Promise<void>;
  downloading: boolean;
  packed: PackedBisLists | null;
} {
  const [downloading, setDownloading] = useState(false);
  const [packed, setPacked] = useState(() => readStored(PACKED_BIS_LISTS_STORAGE_KEY, parsePackedBisLists, null));

  async function download(lists: readonly BisList[]) {
    setDownloading(true);
    try {
      const packedAt = Date.now();
      const addonLists = await loadBisAddonLists(lists);
      downloadZip(dungeonQuestsAddonZip(bisListsLua(addonLists, packedDayText(packedAt))), DUNGEON_QUESTS_ADDON_ZIP_NAME);
      const next: PackedBisLists = { packedAt, lists: Object.fromEntries(lists.map((l) => [l.id, l.updatedAt])) };
      writeStored(PACKED_BIS_LISTS_STORAGE_KEY, next);
      setPacked(next);
      showSuccess(downloadingText(lists.length));
    } catch {
      showError("Couldn't pack your BiS lists into the addon. Check your connection and try again.");
    } finally {
      setDownloading(false);
    }
  }

  return { download, downloading, packed };
}
