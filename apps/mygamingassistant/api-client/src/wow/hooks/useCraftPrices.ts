import { useCallback, useMemo, useRef, useState } from "react";
import { ENCHANT_SLOTS, type EnchantSlot } from "../crafting/cheapestRoute";
import { MAX_PRICE_COPPER, type EnteredPrices } from "../crafting/matPrices";
import { isCraftingProfession } from "../lib/guideProfession";
import { readStored, removeStored, writeStored } from "../lib/platform/deviceStorage";
import type { CraftingProfession } from "../types/crafting";

/**
 * Prices you typed over the auction price, per item. Items rarely overlap
 * between professions, so one map serves every guide.
 */
export const PRICE_OVERRIDES_STORAGE_KEY = "mga.wowForever.professions.priceOverrides.v2";
/**
 * Before auction prices, every price was typed by hand. Those are dropped, not
 * carried over as overrides, because a price typed weeks ago would quietly hide
 * today's auction price.
 */
export const LEGACY_PRICES_STORAGE_KEY = "mga.wowForever.professions.prices.v1";
export const KNOWN_RECIPES_STORAGE_KEY = "mga.wowForever.professions.knownRecipes.v1";
export const ENCHANT_SLOTS_STORAGE_KEY = "mga.wowForever.professions.enchantSlots.v1";

function isObject(raw: unknown): raw is Record<string, unknown> {
  return typeof raw === "object" && raw !== null && !Array.isArray(raw);
}

export function parseStoredPrices(raw: unknown): EnteredPrices | null {
  if (!isObject(raw)) return null;
  const out: Record<string, number> = {};
  for (const [id, value] of Object.entries(raw)) {
    if (!/^\d+$/.test(id) || typeof value !== "number" || !Number.isInteger(value)) continue;
    if (value < 0 || value > MAX_PRICE_COPPER) continue;
    out[id] = value;
  }
  return out;
}

type StoredRecipes = Partial<Record<CraftingProfession, number[]>>;

function parseStoredRecipes(raw: unknown): StoredRecipes | null {
  if (!isObject(raw)) return null;
  const out: StoredRecipes = {};
  for (const [key, list] of Object.entries(raw)) {
    if (isCraftingProfession(key) && Array.isArray(list)) out[key] = list.filter((n): n is number => Number.isInteger(n) && n > 0);
  }
  return out;
}

/** Stored as the slots you *can't* enchant, so every slot is ticked until you untick it. */
function parseStoredSlots(raw: unknown): EnchantSlot[] | null {
  if (!isObject(raw) || !Array.isArray(raw.excluded)) return null;
  return ENCHANT_SLOTS.filter((slot) => (raw.excluded as unknown[]).includes(slot));
}

export interface PriceOverrides {
  /** Only what you typed. `usePricedRoute` merges these over the auction prices. */
  prices: EnteredPrices;
  /** Null drops that item's override, so it goes back to the auction price. */
  setPrice: (itemId: number, copper: number | null) => void;
  /** Replace every override at once (reset to auction prices, and undo the reset). */
  replaceAll: (prices: EnteredPrices) => void;
  /** Puts back prices that were cleared (an Undo), without touching any price typed since: a price you hold now wins. */
  restoreMissing: (prices: EnteredPrices) => void;
}

function readOverrides(): EnteredPrices {
  removeStored(LEGACY_PRICES_STORAGE_KEY);
  return readStored(PRICE_OVERRIDES_STORAGE_KEY, parseStoredPrices, {});
}

/** Prices you typed over the auction price, saved on this device. Without storage it never throws; they just won't persist. */
export function usePriceOverrides(): PriceOverrides {
  const [prices, setPrices] = useState<EnteredPrices>(readOverrides);
  // The latest prices, kept beside the state so a price typed just as its screen goes away is still saved (an updater function would not run once unmounted).
  const latest = useRef<EnteredPrices>(prices);

  const save = useCallback((next: EnteredPrices) => {
    latest.current = next;
    writeStored(PRICE_OVERRIDES_STORAGE_KEY, next);
    setPrices(next);
  }, []);

  const replaceAll = useCallback((next: EnteredPrices) => save(next), [save]);

  const setPrice = useCallback(
    (itemId: number, copper: number | null) => {
      const next = { ...latest.current };
      if (copper === null) delete next[String(itemId)];
      else next[String(itemId)] = copper;
      save(next);
    },
    [save],
  );

  const restoreMissing = useCallback((cleared: EnteredPrices) => save({ ...cleared, ...latest.current }), [save]);

  return { prices, setPrice, replaceAll, restoreMissing };
}

/** The formulas you've ticked on each guide, read once (the Goal planner prices several professions at a time). */
export function readKnownFormulas(): Readonly<Partial<Record<CraftingProfession, ReadonlySet<number>>>> {
  const stored = readStored(KNOWN_RECIPES_STORAGE_KEY, parseStoredRecipes, {});
  const out: Partial<Record<CraftingProfession, ReadonlySet<number>>> = {};
  for (const [profession, list] of Object.entries(stored)) {
    if (isCraftingProfession(profession)) out[profession] = new Set(list);
  }
  return out;
}

/** The formulas (item-learned recipes) you've bought for one profession. */
export function useKnownRecipes(profession: CraftingProfession): [ReadonlySet<number>, (spell: number, known: boolean) => void] {
  const [stored, setStored] = useState<StoredRecipes>(() => readStored(KNOWN_RECIPES_STORAGE_KEY, parseStoredRecipes, {}));
  const known = useMemo(() => new Set(stored[profession] ?? []), [stored, profession]);

  const toggle = useCallback(
    (spell: number, isKnown: boolean) => {
      setStored((prev) => {
        const list = new Set(prev[profession] ?? []);
        if (isKnown) list.add(spell);
        else list.delete(spell);
        const next = { ...prev, [profession]: [...list].sort((a, b) => a - b) };
        writeStored(KNOWN_RECIPES_STORAGE_KEY, next);
        return next;
      });
    },
    [profession],
  );

  return [known, toggle];
}

/** Gear slots you can't put an enchant on (no shield, no two-hander). */
export function useExcludedSlots(): [ReadonlySet<EnchantSlot>, (slot: EnchantSlot, allowed: boolean) => void] {
  const [excluded, setExcluded] = useState<EnchantSlot[]>(() => readStored(ENCHANT_SLOTS_STORAGE_KEY, parseStoredSlots, []));

  const toggle = useCallback((slot: EnchantSlot, allowed: boolean) => {
    setExcluded((prev) => {
      const without = prev.filter((s) => s !== slot);
      const next = allowed ? without : [...without, slot];
      writeStored(ENCHANT_SLOTS_STORAGE_KEY, { excluded: next });
      return next;
    });
  }, []);

  const set = useMemo(() => new Set(excluded), [excluded]);
  return [set, toggle];
}
