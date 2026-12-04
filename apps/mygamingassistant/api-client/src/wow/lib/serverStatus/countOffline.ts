import type { ServerRuleset } from "../../types/serverStatus/serverRuleset";

export function countOffline(rulesets: readonly ServerRuleset[]): number {
  return rulesets.filter((ruleset) => !ruleset.online).length;
}
