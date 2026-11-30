import { PAYEE_RULE_MESSAGES as MSG } from "@mybookkeeper/api-client/constants/payeeRuleMessages";
import { useCreateClassificationRuleMutation } from "@mybookkeeper/api-client/store/classificationRulesApi";
import type { ClassificationRule } from "@mybookkeeper/api-client/types/classification-rule/classification-rule";
import type { Transaction } from "@mybookkeeper/api-client/types/transaction/transaction";
import { payeeRuleFromTransaction } from "@mybookkeeper/api-client/utils/payeeRuleFromTransaction";
import { useToast } from "@platform/mobile";
import { PAYEE_RULE_SAVE_COPY } from "../../constants/payeeRules";
import { runWrite } from "../../lib/runWrite";
import { useWrite } from "../../lib/useWrite";
import { useApplyRuleToPast } from "./useApplyRuleToPast";

/**
 * "Always file payments to this payee like this": a payee rule from the row as saved, then the offer to file
 * the payee's past payments the same way. A rule that can't be saved is told in a toast and never throws, so
 * the transaction's own save stays done.
 */
export function useFilePayeeLikeThis() {
  const { showToast } = useToast();
  const [createRule] = useCreateClassificationRuleMutation();
  const creation = useWrite();
  const applyToPast = useApplyRuleToPast();

  async function fileLikeThis(saved: Transaction): Promise<void> {
    const body = payeeRuleFromTransaction(saved);
    if (body === null) return;
    const made: { rule: ClassificationRule | null } = { rule: null };
    const created = await runWrite(
      creation,
      showToast,
      PAYEE_RULE_SAVE_COPY,
      async () => {
        made.rule = await createRule(body).unwrap();
      },
      { success: () => MSG.saved(body.match_pattern) },
    );
    if (created && made.rule) await applyToPast.offer(made.rule, { quietWhenNone: true });
  }

  return { fileLikeThis, isBusy: creation.isBusy || applyToPast.isBusy };
}
