import { useId, useState } from "react";
import WhereToGetPanel from "@/games/wow-forever/components/builds/WhereToGetPanel";
import { itemStatLines } from "@mygamingassistant/api-client/wow/lib/itemPages/itemStatLines";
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
  const armor = item.armor ? [`${item.armor} Armor`] : [];
  const gives = [...armor, ...itemStatLines(item).map((line) => line.text.replace(/^Equip: /, ""))];
  return (
    <div className="space-y-2">
      {gives.length > 0 ? <p className="text-xs">{gives.join(" · ")}</p> : null}
      <button
        type="button"
        aria-expanded={open}
        aria-controls={open ? panelId : undefined}
        onClick={() => setOpen((v) => !v)}
        className="inline-flex min-h-[44px] sm:min-h-[36px] items-center rounded-md border px-3 text-sm hover:bg-muted/40"
      >
        {open ? "Hide where to get it" : "Where to get it"}
      </button>
      {open ? (
        <div id={panelId}>
          <WhereToGetPanel itemId={item.id} faction={faction} level={level} />
        </div>
      ) : null}
    </div>
  );
}
