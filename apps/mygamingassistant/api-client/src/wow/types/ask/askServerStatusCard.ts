import type { ASK_CARD } from "../../data/ask/askCardKinds";
import type { AskLiveState } from "./askLiveState";
import type { ServerRuleset } from "../serverStatus/serverRuleset";
import type { WowRegion } from "../wowRegion";

/** `server_status`: each ruleset up or down and when it was checked; `error` = Blizzard couldn't be reached. */
export interface AskServerStatusCard {
  kind: typeof ASK_CARD.serverStatus;
  region: WowRegion;
  state: AskLiveState;
  rulesets: ServerRuleset[];
  /** ISO time; null when the check failed. */
  checkedAt: string | null;
  pageHref: string;
}
