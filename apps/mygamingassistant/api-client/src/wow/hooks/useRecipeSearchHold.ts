import { useCallback, useEffect, useState } from "react";
import { RECIPE_SEARCH_WAIT_TICK_MS } from "../data/guild/recipeSearchConfig";

const MS_PER_SECOND = 1_000;

interface RecipeSearchHold {
  /** Milliseconds until searches may be sent again; 0 when they may. */
  msLeft: number;
  /** The server said "too many": hold searches for this many seconds, counted from now on this device's clock. */
  hold: (seconds: number) => void;
}

/** Holds recipe searches back after a 429, counting down each second so the words follow and the search starts again by itself. */
export function useRecipeSearchHold(): RecipeSearchHold {
  const [now, setNow] = useState(() => Date.now());
  const [until, setUntil] = useState(0);
  const hold = useCallback((seconds: number) => {
    const arrived = Date.now();
    setNow(arrived);
    setUntil(arrived + seconds * MS_PER_SECOND);
  }, []);
  const msLeft = Math.max(until - now, 0);
  const isHeld = msLeft > 0;
  useEffect(() => {
    if (!isHeld) return undefined;
    const tick = setInterval(() => setNow(Date.now()), RECIPE_SEARCH_WAIT_TICK_MS);
    return () => clearInterval(tick);
  }, [isHeld]);
  return { msLeft, hold };
}
