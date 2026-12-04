import type { ServerStatusHistoryResponse } from "@mygamingassistant/api-client/wow/types/serverStatus/serverStatusHistoryResponse";
import type { ServerStatusResponse } from "@mygamingassistant/api-client/wow/types/serverStatus/serverStatusResponse";

const RULESETS = [
  { slug: "normal", name: "Normal" },
  { slug: "pvp", name: "PvP" },
  { slug: "rp", name: "Roleplay" },
  { slug: "rppvp", name: "Roleplay PvP" },
];

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString();
}

/** A region's live status, with the first `offline` rulesets down. */
export function liveStatus(offline = 0, region = "us"): ServerStatusResponse {
  return { region, checked_at: hoursAgo(0), rulesets: RULESETS.map((ruleset, index) => ({ ...ruleset, online: index >= offline })) };
}

function history(rulesets: ServerStatusHistoryResponse["rulesets"], region: string): ServerStatusHistoryResponse {
  return { region, generated_at: hoursAgo(0), window_start: hoursAgo(168), check_interval_seconds: 300, max_gap_seconds: 4200, rulesets };
}

/** Hourly points for the last `hours`, down for the hours named. */
function points(hours: number, down: ReadonlySet<number>) {
  return Array.from({ length: hours }, (_, index) => ({ at: hoursAgo(hours - index), status: down.has(hours - index) ? ("down" as const) : ("up" as const) }));
}

/** Two rulesets: Normal had `outages` separate hours down over the last week; PvP has been down for the last hour. */
export function statusHistory(outages = 1, region = "us"): ServerStatusHistoryResponse {
  const down = new Set(Array.from({ length: outages }, (_, index) => 30 + index * 2));
  return history(
    [
      { ...RULESETS[0], since: hoursAgo(29), since_exact: true, points: points(60, down) },
      { ...RULESETS[1], since: hoursAgo(1), since_exact: true, points: points(5, new Set([1])) },
    ],
    region,
  );
}

export function emptyHistory(region = "us"): ServerStatusHistoryResponse {
  return history([], region);
}
