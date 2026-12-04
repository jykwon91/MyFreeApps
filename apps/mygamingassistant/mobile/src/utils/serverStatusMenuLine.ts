import { countOffline } from "@mygamingassistant/api-client/wow/lib/serverStatus/countOffline";
import { serverSummary } from "@mygamingassistant/api-client/wow/lib/serverStatus/serverSummary";
import type { ServerRuleset } from "@mygamingassistant/api-client/wow/types/serverStatus/serverRuleset";
import { SERVER_STATUS_MESSAGES } from "../constants/serverStatus";

/** The menu row's line once a region's status is in: "1 of 4 servers offline · Americas". */
export function serverStatusMenuLine(rulesets: readonly ServerRuleset[], regionName: string): string {
  if (rulesets.length === 0) return SERVER_STATUS_MESSAGES.noServersShort(regionName);
  return `${serverSummary(countOffline(rulesets), rulesets.length).text} · ${regionName}`;
}
