import { useCallback, useEffect, useRef, useState } from "react";
import { parsePrice } from "../crafting/matPrices";
import { priceFieldText } from "../crafting/priceFieldText";
import type { AutoPrice } from "../types/autoPrice";

/** Commit this long after the last keystroke, so the route updates without waiting for blur. */
export const PRICE_DEBOUNCE_MS = 300;

interface PriceFieldEditInput {
  itemId: number;
  /** Your own price in copper; undefined = use the automatic one. */
  value: number | undefined;
  /** The price nobody typed (auction, else worked out); undefined = there is none. */
  auto: AutoPrice | undefined;
  onCommit: (itemId: number, copper: number | null) => void;
}

interface PriceFieldEdit {
  text: string;
  /** Takes what was typed and commits it after a pause. */
  change: (next: string) => void;
  /** Commits at once (blur, Enter); an emptied field goes back to showing the automatic price. */
  settle: (next: string, isBlur: boolean) => void;
  /** Drops your price: the automatic one shows again. */
  reset: () => void;
}

/**
 * One material's price field: its text follows the shown price, and what you type is committed after a pause, on blur or on Enter.
 * Emptying the field, or typing the automatic price, means "use the automatic price".
 */
export function usePriceFieldEdit({ itemId, value, auto, onCommit }: PriceFieldEditInput): PriceFieldEdit {
  const shown = value ?? auto?.copper;
  const [text, setText] = useState(priceFieldText(shown));
  const [lastShown, setLastShown] = useState(shown);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Follow outside changes (new prices, Use auction prices for all, Undo) without fighting what's being typed.
  if (shown !== lastShown) {
    setLastShown(shown);
    const typed = parsePrice(text) ?? undefined;
    if (typed !== shown) setText(priceFieldText(shown));
  }

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  const cancelPending = useCallback((): void => {
    if (timer.current) clearTimeout(timer.current);
    timer.current = null;
  }, []);

  const commit = useCallback(
    (next: string): void => {
      cancelPending();
      if (next.trim() === "" || parsePrice(next) === auto?.copper) {
        if (value !== undefined) onCommit(itemId, null);
        return;
      }
      const copper = parsePrice(next);
      if (copper === null || copper === value) return;
      onCommit(itemId, copper);
    },
    [auto?.copper, cancelPending, itemId, onCommit, value],
  );

  const change = useCallback(
    (next: string): void => {
      setText(next);
      cancelPending();
      timer.current = setTimeout(() => commit(next), PRICE_DEBOUNCE_MS);
    },
    [cancelPending, commit],
  );

  const settle = useCallback(
    (next: string, isBlur: boolean): void => {
      commit(next);
      if (isBlur && next.trim() === "") setText(priceFieldText(auto?.copper));
    },
    [auto?.copper, commit],
  );

  const reset = useCallback((): void => {
    cancelPending();
    setText(priceFieldText(auto?.copper));
    onCommit(itemId, null);
  }, [auto?.copper, cancelPending, itemId, onCommit]);

  return { text, change, settle, reset };
}
