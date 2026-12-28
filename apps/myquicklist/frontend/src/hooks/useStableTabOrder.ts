import { useState } from "react";
import type { QuickList } from "@myquicklist/api-client/types/quick-list/quick-list";
import { orderListTabs } from "@myquicklist/api-client/utils/orderListTabs";

function idsKey(lists: readonly QuickList[]): string {
  return lists
    .map((list) => list.id)
    .sort()
    .join(",");
}

/**
 * The tabs in the order they had when the lists loaded (orderListTabs), with
 * live counts. Unsorted moves first or last only when the lists change (one is
 * added or removed) or `reloadKey` changes (Try again), never under the
 * finger as its count falls to zero.
 */
export function useStableTabOrder(lists: readonly QuickList[], reloadKey: number): QuickList[] {
  const [frozen, setFrozen] = useState<{ ids: string[]; key: string; reloadKey: number } | null>(null);
  const key = idsKey(lists);
  if (lists.length > 0 && (frozen === null || frozen.key !== key || frozen.reloadKey !== reloadKey)) {
    setFrozen({ ids: orderListTabs(lists).map((list) => list.id), key, reloadKey });
  }
  const byId = new Map(lists.map((list) => [list.id, list]));
  const order = frozen === null || frozen.key !== key ? orderListTabs(lists).map((list) => list.id) : frozen.ids;
  return order.flatMap((id) => {
    const list = byId.get(id);
    return list === undefined ? [] : [list];
  });
}
