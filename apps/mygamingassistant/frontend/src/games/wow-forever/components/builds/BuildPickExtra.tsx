import { useId, useState } from "react";
import WhereToGetPanel from "@/games/wow-forever/components/builds/WhereToGetPanel";
import { BUILDS_COPY } from "@mygamingassistant/api-client/wow/data/builds/buildsCopy";
import { buildPickGivesLine } from "@mygamingassistant/api-client/wow/lib/builds/buildPickGives";
import type { ClientItem } from "@mygamingassistant/api-client/wow/types/clientItem";
import type { PlayerFaction } from "@mygamingassistant/api-client/wow/types/worldMap";

interface BuildPickExtraProps {
  item: ClientItem;
  faction: PlayerFaction;
  level: number | null;
}

/** Under a ranked item: what it gives you, and a "Where to get it" that opens in place. */
export default function BuildPickExtra({ item, faction, level }: BuildPickExtraProps) {
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const gives = buildPickGivesLine(item);
  return (
    <div className="space-y-2">
      {gives ? <p className="text-xs">{gives}</p> : null}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-md border px-3 text-sm hover:bg-muted/40"
      >
        {open ? BUILDS_COPY.hideWhereToGet : BUILDS_COPY.whereToGet}
      </button>
      {open ? (
        <div id={panelId}>
          <WhereToGetPanel itemId={item.id} faction={faction} level={level} />
        </div>
      ) : null}
    </div>
  );
}
