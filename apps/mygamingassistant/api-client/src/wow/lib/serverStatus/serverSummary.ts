import type { ServerSummary } from "../../types/serverStatus/serverSummary";

/** "All servers online", "1 of 4 servers offline" or "All servers offline". Needs at least one ruleset. */
export function serverSummary(offlineCount: number, total: number): ServerSummary {
  if (offlineCount === 0) return { tone: "success", text: "All servers online" };
  if (offlineCount === total) return { tone: "danger", text: "All servers offline" };
  return { tone: "warning", text: `${offlineCount} of ${total} servers offline` };
}
