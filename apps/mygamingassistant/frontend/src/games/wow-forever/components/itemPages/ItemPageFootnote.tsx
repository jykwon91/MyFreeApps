import { Link } from "react-router-dom";
import { FACTION_NAME } from "@/games/wow-forever/components/food/detail/detailStyles";
import { ITEM_PAGE_COPY, itemPageSourcesParagraph } from "@mygamingassistant/api-client/wow/data/itemPages/itemPageCopy";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface ItemPageFootnoteProps {
  faction: PlayerFaction;
  clientBuild: string;
}

/** Where each part of the page comes from. */
export default function ItemPageFootnote({ faction, clientBuild }: ItemPageFootnoteProps) {
  return (
    <aside className="rounded-xl border bg-card p-4 space-y-2 text-xs text-muted-foreground">
      <p>
        {ITEM_PAGE_COPY.factionLine(FACTION_NAME[faction])}{" "}
        <Link to="/wow-forever/map" className="text-primary underline-offset-2 hover:underline">
          {ITEM_PAGE_COPY.changeFactionOnMap}
        </Link>
        .
      </p>
      <p>{itemPageSourcesParagraph(clientBuild)}</p>
    </aside>
  );
}
