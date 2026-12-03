import { useCallback, useEffect, useState } from "react";
import { itemPlace } from "@/games/wow-forever/lib/builds/itemPlace";
import { pickNeeds } from "@/games/wow-forever/lib/builds/pickNeeds";
import { shoppingList } from "@/games/wow-forever/lib/builds/shoppingList";
import { loadItemPage } from "@/games/wow-forever/lib/itemPages/itemPageLoader";
import type { ItemPlacesState } from "@/games/wow-forever/types/builds/itemPlacesState";
import type { PlaceSeeker } from "@/games/wow-forever/types/builds/placeSeeker";
import type { PlacedChoice } from "@/games/wow-forever/types/builds/placedChoice";
import type { PlacedPick } from "@/games/wow-forever/types/builds/placedPick";
import type { PlacedSlot } from "@/games/wow-forever/types/builds/placedSlot";
import type { SlotChoices } from "@/games/wow-forever/types/builds/slotChoices";
import { ITEM_PAGE_RESULT } from "@/games/wow-forever/types/itemPages/itemPageResultKind";
import type { RankedGearItem } from "@/games/wow-forever/types/rankedGearItem";

async function placed({ item, facts }: RankedGearItem, seeker: PlaceSeeker): Promise<PlacedChoice> {
  const result = await loadItemPage(item.id);
  if (result.kind !== ITEM_PAGE_RESULT.found) throw new Error(`No item page for listed item ${item.id}`);
  return { item, where: itemPlace(result.page, seeker), needs: pickNeeds(facts) };
}

async function placedSlot(slot: SlotChoices, seeker: PlaceSeeker): Promise<PlacedSlot> {
  const choices = await Promise.all(slot.items.map((ranked) => placed(ranked, seeker)));
  return { slotLabel: slot.slotLabel, wanted: slot.wanted, choices };
}

interface Loaded {
  slots: readonly SlotChoices[];
  seeker: PlaceSeeker;
  attempt: number;
  picks: PlacedPick[] | null;
}

/** The shopping list, with where to get each item from the item pages' own data. Both arguments must be memoised. */
export function useItemPlaces(slots: readonly SlotChoices[], seeker: PlaceSeeker): ItemPlacesState {
  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const retry = useCallback(() => setAttempt((n) => n + 1), []);

  useEffect(() => {
    let live = true;
    Promise.all(slots.map((slot) => placedSlot(slot, seeker))).then(
      (all) => live && setLoaded({ slots, seeker, attempt, picks: shoppingList(all) }),
      () => live && setLoaded({ slots, seeker, attempt, picks: null }),
    );
    return () => {
      live = false;
    };
  }, [slots, seeker, attempt]);

  if (!loaded || loaded.slots !== slots || loaded.seeker !== seeker) return { status: "loading" };
  if (loaded.picks) return { status: "ready", picks: loaded.picks };
  return { status: "error", retry, retrying: loaded.attempt !== attempt };
}
