import { LOAD_STATUS } from "@/games/wow-forever/data/loadStatus";
import { useEffect, useState } from "react";
import { loadCraftingData } from "@/games/wow-forever/crafting/loadCraftingData";
import type { CraftingProfession } from "@/games/wow-forever/types/crafting";
import type { CraftingData } from "@/games/wow-forever/types/craftingData";
import { reloadApp } from "@/games/wow-forever/lib/platform/reloadApp";

export type CraftingDataState =
  | { status: typeof LOAD_STATUS.loading }
  | { status: typeof LOAD_STATUS.error; retry: () => void }
  | { status: typeof LOAD_STATUS.ready; data: CraftingData };

/** The generated recipe, trainer and source data for one crafting profession. */
export function useCraftingData(profession: CraftingProfession): CraftingDataState {
  const [result, setResult] = useState<{ profession: CraftingProfession; data: CraftingData | null } | null>(null);

  useEffect(() => {
    let live = true;
    loadCraftingData(profession).then(
      (data) => live && setResult({ profession, data }),
      () => live && setResult({ profession, data: null }),
    );
    return () => {
      live = false;
    };
  }, [profession]);

  if (!result || result.profession !== profession) return { status: LOAD_STATUS.loading };
  if (!result.data) return { status: LOAD_STATUS.error, retry: reloadApp };
  return { status: LOAD_STATUS.ready, data: result.data };
}
