/**
 * `server_status` — the Server status page's live check (`/api/wow/server-status`).
 * When Blizzard can't be reached Claude is told so, never that the servers are down.
 */
import { ASK_CARD } from "../../../data/ask/askCardKinds";
import { ASK_LIVE } from "../../../data/ask/askLiveStates";
import { ASK_TOOL_NOTE } from "../../../data/ask/askToolNotes";
import { serverStatusHref } from "../askGuideLinks";
import { regionLabel } from "../askRegion";
import { relativeTime } from "../../serverStatusTime";
import type { AskRegionInput } from "../../../types/ask/askRegionInput";
import type { AskServerStatusCard } from "../../../types/ask/askServerStatusCard";
import type { AskToolData } from "../../../types/ask/askToolData";
import type { AskToolOutcome } from "../../../types/ask/askToolOutcome";
import type { ServerStatusResponse } from "../../../types/serverStatus/serverStatusResponse";

export async function serverStatusTool(input: AskRegionInput, data: AskToolData): Promise<AskToolOutcome> {
  const region = input.region ?? data.region;
  const card: AskServerStatusCard = {
    kind: ASK_CARD.serverStatus,
    region,
    state: ASK_LIVE.error,
    rulesets: [],
    checkedAt: null,
    pageHref: serverStatusHref(),
  };

  let status: ServerStatusResponse;
  try {
    status = await data.loadServerStatus(region);
  } catch {
    return { content: JSON.stringify({ error: ASK_TOOL_NOTE.statusFailed }), isError: true, card };
  }

  const listed = status.rulesets.length > 0;
  const result = {
    region: regionLabel(region),
    checked: relativeTime(status.checked_at),
    note: listed ? null : ASK_TOOL_NOTE.statusNone,
    rulesets: status.rulesets.map((r) => ({ name: r.name, up: r.online })),
  };
  return {
    content: JSON.stringify(result),
    isError: false,
    card: {
      ...card,
      state: listed ? ASK_LIVE.ready : ASK_LIVE.none,
      rulesets: status.rulesets,
      checkedAt: status.checked_at,
    },
  };
}
