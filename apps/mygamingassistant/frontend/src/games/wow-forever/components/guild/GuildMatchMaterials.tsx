import { useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import ItemNameLink from "@/games/wow-forever/components/itemPages/ItemNameLink";
import { GUILD_HELP_TEXT } from "@mygamingassistant/api-client/wow/data/guild/guildHelpConfig";
import { formatCost } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { CraftReagent } from "@mygamingassistant/api-client/wow/types/crafting";

interface GuildMatchMaterialsProps {
  /** What the materials make. */
  name: string;
  reagents: readonly CraftReagent[];
  prices: AuctionPrices | null | undefined;
  /** Starts closed, behind a button. */
  collapsible: boolean;
}

/** A craft's reagents with each one's auction price. */
export default function GuildMatchMaterials({ name, reagents, prices, collapsible }: GuildMatchMaterialsProps) {
  const [open, setOpen] = useState(false);
  const Chevron = open ? ChevronUp : ChevronDown;
  return (
    <>
      {collapsible && (
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen(!open)}
          className="inline-flex min-h-[44px] items-center gap-1 rounded-md border px-3 text-sm font-medium"
        >
          <Chevron className="h-4 w-4" aria-hidden />
          {open ? GUILD_HELP_TEXT.hideMaterials : GUILD_HELP_TEXT.showMaterials}
        </button>
      )}
      {(!collapsible || open) && (
        <ul className="space-y-0.5" aria-label={GUILD_HELP_TEXT.reagentsFor(name)}>
          {reagents.map((r) => {
            const unitPrice = prices?.byId.get(r.id)?.marketValue;
            return (
              <li key={r.id} className="flex items-center gap-1.5 text-muted-foreground">
                <span className="tabular-nums font-medium text-foreground">{r.count}×</span>
                <ItemNameLink itemId={r.id} name={r.name} withIcon />
                {unitPrice !== undefined && <span className="text-xs">{GUILD_HELP_TEXT.reagentPrice(formatCost(unitPrice))}</span>}
              </li>
            );
          })}
        </ul>
      )}
    </>
  );
}
