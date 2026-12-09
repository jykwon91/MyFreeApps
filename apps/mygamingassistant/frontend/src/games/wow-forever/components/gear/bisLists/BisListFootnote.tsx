import { Link } from "react-router-dom";
import { WEAPON_NOTE } from "@mygamingassistant/api-client/wow/data/bisLists/bisSlots";
import { DUNGEON_QUESTS_ADDON_PATH } from "@mygamingassistant/api-client/wow/data/dungeonQuestsAddon/dungeonQuestsAddonLink";

/** What a list is and isn't: saved here only, shared in the link itself; every source is on the item's page; the addon marks it in game. */
export default function BisListFootnote() {
  return (
    <div className="text-xs text-muted-foreground space-y-1">
      <p>{WEAPON_NOTE}</p>
      <p>
        Lists are saved in this browser only. A copied link carries the whole list inside the link itself; nothing is
        sent to a server.
      </p>
      <p>Each item&apos;s page lists every source.</p>
      <p>
        <Link to={DUNGEON_QUESTS_ADDON_PATH} className="underline" data-testid="bis-lists-addon-link">
          Mark your lists in game
        </Link>
        : the MGA Dungeon Quests addon tags their items on dungeon boss loot.
      </p>
    </div>
  );
}
