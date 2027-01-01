import type { NetWorthChartRow } from "@mybookkeeper/api-client/types/net-worth/net-worth-chart-row";
import { formatAccountDate } from "@mybookkeeper/api-client/utils/financialAccountFormat";

/** The first and last day under the chart: "Nov 24", or "Nov 24, 2025" when the range crosses a year, so the ends can't be taken for the same year. */
export function netWorthAxisDays(rows: readonly NetWorthChartRow[]): { first: string; last: string } {
  const first = rows[0];
  const last = rows[rows.length - 1];
  if (!first || !last) return { first: "", last: "" };
  if (first.day.slice(0, 4) === last.day.slice(0, 4)) return { first: first.label, last: last.label };
  return { first: formatAccountDate(first.day), last: formatAccountDate(last.day) };
}
