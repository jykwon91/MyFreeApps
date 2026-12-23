import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import { RAID_PREP_COPY } from "@mygamingassistant/api-client/wow/data/raidPrep/raidPrepCopy";
import PriceStatus from "@/games/wow-forever/components/prices/PriceStatus";
import RaidSupplyRow from "@/games/wow-forever/components/raidPrep/RaidSupplyRow";
import { useAuctionPrices } from "@mygamingassistant/api-client/wow/hooks/useAuctionPrices";
import { useConsumableRecipeLoad } from "@mygamingassistant/api-client/wow/hooks/useConsumableRecipeLoad";
import { usePlayerSettings } from "@mygamingassistant/api-client/wow/hooks/usePlayerSettings";
import type { SourceLookup } from "@mygamingassistant/api-client/wow/data/sourceDecode";
import { ownershipOf } from "@mygamingassistant/api-client/wow/lib/owned/ownershipOf";
import { supplyHeldText } from "@mygamingassistant/api-client/wow/lib/owned/supplyHeldText";
import { supplyResetChanges } from "@mygamingassistant/api-client/wow/lib/raidPrep/supplyResetChanges";
import { supplyTickState } from "@mygamingassistant/api-client/wow/lib/raidPrep/supplyTickState";
import { supplyToggleChanges } from "@mygamingassistant/api-client/wow/lib/raidPrep/supplyToggleChanges";
import type { OwnedItems } from "@mygamingassistant/api-client/wow/types/owned/ownedItems";
import type { Checklist } from "@mygamingassistant/api-client/wow/types/checklists/checklist";
import type { ConsumableRow } from "@mygamingassistant/api-client/wow/types/raidPrep/consumableRow";
import type { RaidPrepData } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepData";
import type { SupplyTickChanges } from "@mygamingassistant/api-client/wow/types/raidPrep/supplyTickChanges";
import type { RaidPrepKey } from "@mygamingassistant/api-client/wow/types/raidPrep/raidPrepKey";

const NO_RECIPES: ReadonlyMap<number, CraftRecipe> = new Map();

interface RaidSuppliesProps {
  raid: RaidPrepKey;
  rows: readonly ConsumableRow[];
  data: RaidPrepData;
  sources: SourceLookup;
  ticks: Checklist;
  /** What the character carries: a supply in the bags is ticked for you, unless the player says otherwise. */
  owned: OwnedItems;
}

/** The raid's consumables: ticks are per raid and cleared for the next run, because they get used up. */
export default function RaidSupplies({ raid, rows, data, sources, ticks, owned }: RaidSuppliesProps) {
  const [player] = usePlayerSettings();
  const { prices } = useAuctionPrices();
  const load = useConsumableRecipeLoad(data.items);
  // Until the recipes load (or if they never do) the rows name the profession alone, as before.
  const context = { recipes: load.status === "ready" ? load.data : NO_RECIPES, sources, prices, player };
  const apply = ({ on, off }: SupplyTickChanges) => {
    if (off.length > 0) ticks.setMany(off, false);
    if (on.length > 0) ticks.setMany(on, true);
  };
  return (
    <div className="space-y-3">
      <PriceStatus withoutPrices={RAID_PREP_COPY.withoutPrices} />
      <ul className="grid items-start gap-2 md:grid-cols-2">
        {rows.map((row) => (
          <RaidSupplyRow
            key={row[0]}
            row={row}
            item={data.items[String(row[0])]}
            state={supplyTickState(raid, row[0], owned, ticks.checked)}
            heldText={supplyHeldText(ownershipOf(owned, row[0]), owned)}
            onToggle={() => apply(supplyToggleChanges(raid, row[0], owned, ticks.checked))}
            context={context}
          />
        ))}
      </ul>
      <button
        type="button"
        className="min-h-11 rounded-md border px-4 text-sm hover:bg-muted disabled:opacity-50"
        disabled={!rows.some(([id]) => supplyTickState(raid, id, owned, ticks.checked).checked)}
        onClick={() => apply(supplyResetChanges(raid, rows, owned, ticks.checked))}
      >
        {RAID_PREP_COPY.untickAll}
      </button>
    </div>
  );
}
