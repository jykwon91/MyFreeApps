import { PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import { useApplyRuleToPastMutation, useLazyGetRulePastMatchesQuery } from "@mybookkeeper/api-client/store/classificationRulesApi";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import { useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import { PAYEE_RULE_APPLY_COPY } from "../../constants/payeeRules";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import { askToApplyRuleToPast } from "./askToApplyRuleToPast";

interface OfferOptions {
  /** Say nothing when there's nothing to file, for an offer the person didn't ask for. */
  quietWhenNone?: boolean;
}

/** "Apply to past payments": counts what a rule would refile, asks, then files it. Used by the rule's screen and by the transaction form. */
export function useApplyRuleToPast() {
  const { showToast } = useToast();
  const [countPastMatches] = useLazyGetRulePastMatchesQuery();
  const [applyRuleToPast] = useApplyRuleToPastMutation();
  const applying = useWrite();
  const [isBusy, setIsBusy] = useState(false);
  // State turns true a render after the tap; a second tap in that gap would count and ask twice.
  const isWorking = useRef(false);

  async function countMatches(ruleId: string): Promise<number | null> {
    try {
      return (await countPastMatches(ruleId).unwrap()).count;
    } catch (error) {
      if (!isCancelledRequest(error)) showToast(MSG.couldntCount, "error");
      return null;
    }
  }

  async function apply(rule: { id: string; match_pattern: string }): Promise<void> {
    let applied = 0;
    await runWrite(
      applying,
      showToast,
      PAYEE_RULE_APPLY_COPY,
      async () => {
        applied = (await applyRuleToPast(rule.id).unwrap()).applied;
      },
      { success: () => MSG.applied(applied, rule.match_pattern) },
    );
  }

  /** Resolves once the question is answered and any filing is done, or at once when there's nothing to ask. */
  async function offer(rule: { id: string; match_pattern: string }, { quietWhenNone = false }: OfferOptions = {}): Promise<void> {
    if (isWorking.current) return;
    isWorking.current = true;
    setIsBusy(true);
    try {
      const count = await countMatches(rule.id);
      if (count === null) return;
      if (count === 0) {
        if (!quietWhenNone) showToast(MSG.nothingToApply(rule.match_pattern));
        return;
      }
      if (await askToApplyRuleToPast(rule.match_pattern, count)) await apply(rule);
    } finally {
      isWorking.current = false;
      setIsBusy(false);
    }
  }

  return { offer, isBusy };
}
