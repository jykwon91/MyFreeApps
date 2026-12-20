import { useCallback, useEffect, useState } from "react";
import { loadFoodPageData } from "../food/loadFoodPageData";
import type { FoodPageData } from "../types/foodPageData";
import type { FoodPageState } from "../types/foodPageState";

interface Loaded {
  attempt: number;
  data: FoodPageData | null;
}

/** The food pages' data, loaded only when one opens; loads again on retry after a failed load. */
export function useFoodPageData(): FoodPageState {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    loadFoodPageData().then(
      (data) => live && setLoaded({ attempt, data }),
      () => live && setLoaded({ attempt, data: null }),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (!loaded) return { status: "loading" };
  if (loaded.data) return { status: "ready", data: loaded.data };
  return { status: "error", retry, retrying: loaded.attempt !== attempt };
}
