import { useEffect, useId, useState } from "react";
import { Button } from "@platform/ui";
import CraftFormulaChecklist from "@/games/wow-forever/components/crafting/CraftFormulaChecklist";
import CraftPriceField from "@/games/wow-forever/components/crafting/CraftPriceField";
import CraftSlotChecklist from "@/games/wow-forever/components/crafting/CraftSlotChecklist";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { EnchantSlot } from "@mygamingassistant/api-client/wow/crafting/cheapestRoute";
import type { PriceItem } from "@mygamingassistant/api-client/wow/crafting/priceItems";
import { autoPriceSource } from "@mygamingassistant/api-client/wow/crafting/autoPriceText";
import { CRAFT_PRICES_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftPricesCopy";
import type { EnteredPrices } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { essenceHint, isOverridden, priceSummaryText } from "@mygamingassistant/api-client/wow/crafting/pricePanelText";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { AutoPrice } from "@mygamingassistant/api-client/wow/types/autoPrice";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";

/** How long "Undo" stays after a reset to auction prices. */
export const UNDO_MS = 6000;

interface CraftPricesPanelProps {
  items: { main: readonly PriceItem[]; more: readonly PriceItem[] };
  /** Only the prices you typed. */
  overrides: EnteredPrices;
  /** Null while loading, or when the prices didn't load. */
  auction: AuctionPrices | null;
  /** Each material's price nobody typed: its auction price, else one worked out from other prices. */
  autoPrices: ReadonlyMap<number, AutoPrice>;
  onPrice: (itemId: number, copper: number | null) => void;
  onReplaceAll: (prices: EnteredPrices) => void;
  /** "Bolts … are priced from the cloth they're made of." */
  selfMadeNote: string;
  formulas: readonly CraftRecipe[];
  knownFormulas: ReadonlySet<number>;
  assumedFormulas: ReadonlySet<number>;
  onFormula: (spell: number, known: boolean) => void;
  /** Enchanting only. */
  slots: { excluded: ReadonlySet<EnchantSlot>; onToggle: (slot: EnchantSlot, allowed: boolean) => void } | null;
  place: CraftPlace;
}

/**
 * "Prices": every material at its auction price, with an optional price of
 * your own (say, for what you farm yourself). It also holds the formulas you
 * own and, for Enchanting, the gear you can enchant: everything the cheapest
 * route needs to know. Collapsed to one summary line until opened.
 */
export default function CraftPricesPanel({
  items,
  overrides,
  auction,
  autoPrices,
  onPrice,
  onReplaceAll,
  selfMadeNote,
  formulas,
  knownFormulas,
  assumedFormulas,
  onFormula,
  slots,
  place,
}: CraftPricesPanelProps) {
  const panelId = useId();
  const [open, setOpen] = useState(false);
  const [undo, setUndo] = useState<EnteredPrices | null>(null);
  const all = [...items.main, ...items.more];
  const names = new Map(all.map((i) => [i.id, i.name]));
  const anyOwn = all.some((i) => isOverridden(overrides, i));

  useEffect(() => {
    if (!undo) return;
    const timer = setTimeout(() => setUndo(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [undo]);

  function resetPrices(): void {
    // Only this guide's materials. The other profession's prices stay.
    const next: Record<string, number> = { ...overrides };
    for (const item of all) delete next[String(item.id)];
    setUndo(overrides);
    onReplaceAll(next);
  }

  function field(item: PriceItem) {
    const auto = autoPrices.get(item.id);
    return (
      <li key={item.id}>
        <CraftPriceField
          itemId={item.id}
          name={item.name}
          value={overrides[String(item.id)]}
          auto={auto}
          autoSource={auto ? autoPriceSource(auto, names) : ""}
          loaded={auction !== null}
          onCommit={onPrice}
          hint={essenceHint(item, names)}
        />
      </li>
    );
  }

  return (
    <section className="rounded-xl border bg-card p-3 sm:p-4 space-y-2" aria-label={CRAFT_PRICES_COPY.title}>
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="w-full min-h-[44px] flex flex-col items-start text-left"
      >
        <span className="font-semibold">
          {CRAFT_PRICES_COPY.title} <span aria-hidden>{open ? "▲" : "▼"}</span>
        </span>
        <span className="text-sm text-muted-foreground">{priceSummaryText(auction, autoPrices, overrides, items.main)}</span>
      </button>

      <div id={panelId} hidden={!open} className="space-y-4 pt-1">
        <p className="text-sm text-muted-foreground">{CRAFT_PRICES_COPY.intro}</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3">{items.main.map(field)}</ul>
        <p className="text-xs text-muted-foreground">{selfMadeNote}</p>
        {items.more.length ? (
          <details>
            <summary className="cursor-pointer min-h-[44px] flex items-center text-sm font-medium">
              {CRAFT_PRICES_COPY.moreMaterials(items.more.length)}
            </summary>
            <ul className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">{items.more.map(field)}</ul>
          </details>
        ) : null}

        <div className="flex flex-wrap items-center gap-3">
          <Button variant="link" className="min-h-[44px]" onClick={resetPrices} disabled={!anyOwn}>
            {CRAFT_PRICES_COPY.useAuctionPrices}
          </Button>
          {undo ? (
            <p className="text-sm flex items-center gap-2" role="status">
              {CRAFT_PRICES_COPY.backToAuction}
              <Button
                variant="link"
                className="min-h-[44px]"
                onClick={() => {
                  onReplaceAll(undo);
                  setUndo(null);
                }}
              >
                {CRAFT_PRICES_COPY.undo}
              </Button>
            </p>
          ) : null}
        </div>

        <CraftFormulaChecklist
          title={CRAFT_PRICES_COPY.formulasTitle}
          formulas={formulas}
          known={knownFormulas}
          assumed={assumedFormulas}
          onToggle={onFormula}
          place={place}
        />
        {slots ? <CraftSlotChecklist excluded={slots.excluded} onToggle={slots.onToggle} /> : null}
      </div>
    </section>
  );
}
