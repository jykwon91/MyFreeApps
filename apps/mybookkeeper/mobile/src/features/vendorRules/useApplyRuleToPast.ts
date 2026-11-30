import { PAYEE_RULE_APPLY_FAILURE_MESSAGES, PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import { useApplyRuleToPastMutation, useLazyGetRulePastMatchesQuery } from "@mybookkeeper/api-client/store/classificationRulesApi";
import { isCancelledRequest } from "@platform/core/utils/isCancelledRequest";
import type { ClassificationRule } from "@mybookkeeper/api-client/types/classification-rule/classification-rule";
import { useToast } from "@platform/mobile";
import { useRef, useState } from "react";
import type { OfferRuleToPastOptions } from "../../types/OfferRuleToPastOptions";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import { askToApplyRuleToPast } from "./askToApplyRuleToPast";

/** "Apply to past payments": counts what a rule would refile, asks, then files it. Used by the rule's screen and by the transaction form. */
export function useApplyRuleToPast() {
  const { showToast } = useToast();
  const [countPastMatches] = useLazyGetRulePastMatchesQuery();
  const [applyRuleToPast] = useApplyRuleToPastMutation();
  const applying = useWrite();
  const [isBusy, setIsBusy] = useState(false);
  const [isFiling, setIsFiling] = useState(false);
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

  async function apply(rule: Pick<ClassificationRule, "id" | "match_pattern">): Promise<void> {
    let applied = 0;
    setIsFiling(true);
    await runWrite(
      applying,
      showToast,
      PAYEE_RULE_APPLY_FAILURE_MESSAGES,
      async () => {
        applied = (await applyRuleToPast(rule.id).unwrap()).applied;
      },
      { success: () => MSG.applied(applied, rule.match_pattern) },
    );
    setIsFiling(false);
  }

  /** Resolves once the question is answered and any filing is done, or at once when there's nothing to ask. */
  async function offer(rule: Pick<ClassificationRule, "id" | "match_pattern">, { quietWhenNone = false }: OfferRuleToPastOptions = {}): Promise<void> {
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

  return { offer, isBusy, isFiling };
}
