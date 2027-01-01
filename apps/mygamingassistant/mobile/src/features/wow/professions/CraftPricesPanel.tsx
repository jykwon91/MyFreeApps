import type { EnchantSlot } from "@mygamingassistant/api-client/wow/crafting/cheapestRoute";
import { autoPriceSource } from "@mygamingassistant/api-client/wow/crafting/autoPriceText";
import type { EnteredPrices } from "@mygamingassistant/api-client/wow/crafting/matPrices";
import { essenceHint, isOverridden, priceSummaryText } from "@mygamingassistant/api-client/wow/crafting/pricePanelText";
import type { PriceItem } from "@mygamingassistant/api-client/wow/crafting/priceItems";
import { CRAFT_PRICES_COPY } from "@mygamingassistant/api-client/wow/data/professions/crafting/craftPricesCopy";
import type { AuctionPrices } from "@mygamingassistant/api-client/wow/types/auctionPrices";
import type { AutoPrice } from "@mygamingassistant/api-client/wow/types/autoPrice";
import type { CraftPlace } from "@mygamingassistant/api-client/wow/types/craftPlace";
import type { CraftRecipe } from "@mygamingassistant/api-client/wow/types/crafting";
import { LoadingButton, useTheme, useToast } from "@platform/mobile";
import { useEffect, useRef } from "react";
import { Text, View } from "react-native";
import { PROFESSIONS_MESSAGES, PROFESSIONS_TEST_IDS } from "../../../constants/wowProfessions";
import Disclosure from "../shared/Disclosure";
import FoldingSection from "../shared/FoldingSection";
import CraftFormulaChecklist from "./CraftFormulaChecklist";
import CraftPriceField from "./CraftPriceField";
import CraftSlotChecklist from "./CraftSlotChecklist";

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
  /** Undo: puts back the prices the reset cleared, leaving any typed since. */
  onRestore: (prices: EnteredPrices) => void;
  /** "Bolts ... are priced from the cloth they're made of." */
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
 * "Prices": every material at its auction price, with an optional price of your own (say, for what you farm yourself). It also holds the
 * formulas you own and, for Enchanting, the gear you can enchant: everything the cheapest route needs to know. Folded to one summary line until opened.
 */
export default function CraftPricesPanel({ items, overrides, auction, autoPrices, onPrice, onReplaceAll, onRestore, selfMadeNote, formulas, knownFormulas, assumedFormulas, onFormula, slots, place }: CraftPricesPanelProps) {
  const { colors, spacing, fontSize } = useTheme();
  const { showToast, dismissToast } = useToast();
  // The Undo toast outlives this panel, but its Undo belongs to these prices: it goes when the panel does.
  const offered = useRef<string | null>(null);
  useEffect(
    () => () => {
      if (offered.current) dismissToast(offered.current);
    },
    [dismissToast],
  );
  const all = [...items.main, ...items.more];
  const names = new Map(all.map((item) => [item.id, item.name]));
  const anyOwn = all.some((item) => isOverridden(overrides, item));
  const summary = priceSummaryText(auction, autoPrices, overrides, items.main);

  function resetPrices(): void {
    // Only this guide's materials. The other profession's prices stay.
    const next: Record<string, number> = { ...overrides };
    const cleared: Record<string, number> = {};
    for (const item of all) {
      const key = String(item.id);
      if (key in next) cleared[key] = next[key];
      delete next[key];
    }
    onReplaceAll(next);
    offered.current = CRAFT_PRICES_COPY.backToAuction;
    showToast(CRAFT_PRICES_COPY.backToAuction, "success", { label: CRAFT_PRICES_COPY.undo, accessibilityHint: PROFESSIONS_MESSAGES.priceUndoHint, onPress: () => onRestore(cleared) });
  }

  function field(item: PriceItem) {
    const auto = autoPrices.get(item.id);
    return (
      <CraftPriceField
        auto={auto}
        autoSource={auto ? autoPriceSource(auto, names) : ""}
        hint={essenceHint(item, names)}
        itemId={item.id}
        key={item.id}
        loaded={auction !== null}
        name={item.name}
        onCommit={onPrice}
        value={overrides[String(item.id)]}
      />
    );
  }

  return (
    <FoldingSection actionLabel={PROFESSIONS_MESSAGES.pricesActionLabel(summary)} summary={summary} testID={PROFESSIONS_TEST_IDS.prices} title={CRAFT_PRICES_COPY.title}>
      <View style={{ gap: spacing.md }}>
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{CRAFT_PRICES_COPY.intro}</Text>
        {items.main.map(field)}
        <Text style={{ fontSize: fontSize.sm, color: colors.mutedForeground }}>{selfMadeNote}</Text>
        {items.more.length > 0 ? <Disclosure label={CRAFT_PRICES_COPY.moreMaterials(items.more.length)}>{items.more.map(field)}</Disclosure> : null}
        <LoadingButton disabled={!anyOwn} onPress={resetPrices} variant="secondary">
          {CRAFT_PRICES_COPY.useAuctionPrices}
        </LoadingButton>
        <CraftFormulaChecklist assumed={assumedFormulas} formulas={formulas} known={knownFormulas} onToggle={onFormula} place={place} />
        {slots ? <CraftSlotChecklist excluded={slots.excluded} onToggle={slots.onToggle} /> : null}
      </View>
    </FoldingSection>
  );
}
