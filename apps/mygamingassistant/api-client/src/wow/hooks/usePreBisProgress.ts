import { useMemo } from "react";
import { PRE_BIS_HAVE_STORAGE_KEY } from "../data/preBis/preBisConfig";
import { heldItemIds } from "../lib/owned/heldItemIds";
import { preBisPlanView } from "../lib/preBis/preBisPlanView";
import { useChecklist } from "./useChecklist";
import type { OwnedItems } from "../types/owned/ownedItems";
import type { PreBisPlan } from "../types/preBis/preBisPlan";
import type { PreBisProgress } from "../types/preBis/preBisProgress";
import type { PlayerFaction } from "../types/worldMap";

/** The plan with the player's ticks, worn and carried items and covered picks counted: runs and route for what is left, and the slots done last. */
export function usePreBisProgress(plan: PreBisPlan, items: OwnedItems, covered: ReadonlyMap<number, string>, faction: PlayerFaction): PreBisProgress {
  const have = useChecklist(PRE_BIS_HAVE_STORAGE_KEY);
  const ownedIds = useMemo(() => new Set([...have.checked, ...heldItemIds(items), ...[...covered.keys()].map(String)]), [have.checked, items, covered]);
  const { runs, route } = useMemo(() => preBisPlanView(plan, ownedIds, faction), [plan, ownedIds, faction]);
  const counted = useMemo(() => {
    const isDone = (id: number | undefined) => id !== undefined && ownedIds.has(String(id));
    const withPick = plan.slots.filter((s) => s.pick);
    // Ticked slots sink to the bottom; the order is otherwise the character sheet's.
    const slots = [...plan.slots].sort((a, b) => Number(isDone(a.pick?.ranked.item.id)) - Number(isDone(b.pick?.ranked.item.id)));
    return {
      slots,
      done: withPick.filter((s) => isDone(s.pick?.ranked.item.id)).length,
      withPick: withPick.length,
      unknown: plan.slots.length - withPick.length,
    };
  }, [ownedIds, plan]);
  return { have, runs, route, ...counted };
}
