import { useEffect, useState } from "react";
import { HUNTER_PETS_STATUS } from "@/games/wow-forever/data/hunterPets/hunterPetsConfig";
import { loadHunterPets } from "@/games/wow-forever/lib/hunterPets/loadHunterPets";
import type { HunterPetsData } from "@/games/wow-forever/types/hunterPets/hunterPetsData";
import type { HunterPetsState } from "@/games/wow-forever/types/hunterPets/hunterPetsState";
import { reloadApp } from "@/games/wow-forever/lib/platform/reloadApp";

/** The Hunter pets data, loaded when the page opens. */
export function useHunterPets(): HunterPetsState {
  const [data, setData] = useState<HunterPetsData | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let live = true;
    loadHunterPets().then(
      (loaded) => live && setData(loaded),
      () => live && setFailed(true),
    );
    return () => {
      live = false;
    };
  }, []);

  if (data) return { status: HUNTER_PETS_STATUS.ready, data };
  if (failed) return { status: HUNTER_PETS_STATUS.error, retry: reloadApp };
  return { status: HUNTER_PETS_STATUS.loading };
}
