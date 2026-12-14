import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import RaidSupplyRow from "@/games/wow-forever/components/raidPrep/RaidSupplyRow";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useConsumableRecipes } from "@mygamingassistant/api-client/wow/hooks/useConsumableRecipes";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import { supplyTickId } from "@mygamingassistant/api-client/wow/lib/raidPrep/raidPrepIds";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { ownershipOf } from "@mygamingassistant/api-client/wow/lib/owned/ownershipOf";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { ConsumableRow } from "@mygamingassistant/api-client/wow/types/raidPrep/consumableRow";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";

interface RaidSuppliesProps {
  raid: RaidPrepKey;
  rows: readonly ConsumableRow[];
  data: RaidPrepData;
  sources: SourceLookup;
  ticks: Checklist;
  /** What the character carries: a supply in the bags or bank is ticked for you. */
  owned: OwnedItems;
}

/** The raid's consumables: ticks are per raid and cleared for the next run, because they get used up. */
export default function RaidSupplies({ raid, rows, data, sources, ticks, owned }: RaidSuppliesProps) {
  const [player] = usePlayerSettings();
  const { prices } = useAuctionPrices();
  const recipes = useConsumableRecipes(data.items);
  const context = { recipes, sources, prices, player };
  const ids = rows.map(([itemId]) => supplyTickId(raid, itemId));
  return (
    <div className="space-y-3">
      <PriceStatus withoutPrices="showing consumables without prices" />
      <ul className="grid items-start gap-2 md:grid-cols-2">
        {rows.map((row) => {
          const id = supplyTickId(raid, row[0]);
          return (
            <RaidSupplyRow
              key={row[0]}
              row={row}
              item={data.items[String(row[0])]}
              checked={ticks.checked.has(id)}
              have={ownershipOf(owned, row[0])}
              known={owned.state === "ready"}
              onToggle={() => ticks.toggle(id)}
              context={context}
            />
          );
        })}
      </ul>
      <button
        type="button"
        className="min-h-11 rounded-md border px-4 text-sm hover:bg-muted disabled:opacity-50"
        disabled={!ids.some((id) => ticks.checked.has(id))}
        onClick={() => ticks.setMany(ids, false)}
      >
        Untick all for the next raid
      </button>
    </div>
  );
}
