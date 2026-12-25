import type { NetWorthHistoryPoint } from "@mybookkeeper/api-client/types/net-worth/net-worth-history-point";

export interface NetWorthHistorySummary {
  start: NetWorthHistoryPoint;
  latest: NetWorthHistoryPoint;
  lowest: NetWorthHistoryPoint;
  highest: NetWorthHistoryPoint;
}

/** Four of the points themselves, picked and never added up: where the range starts and ends, and its lowest and highest day (the earliest when several tie). Null with no points. */
export function netWorthHistorySummary(points: readonly NetWorthHistoryPoint[]): NetWorthHistorySummary | null {
  if (points.length === 0) return null;
  let lowest = points[0];
  let highest = points[0];
  for (const point of points) {
    if (point.net_cents < lowest.net_cents) lowest = point;
    if (point.net_cents > highest.net_cents) highest = point;
  }
  return { start: points[0], latest: points[points.length - 1], lowest, highest };
}
