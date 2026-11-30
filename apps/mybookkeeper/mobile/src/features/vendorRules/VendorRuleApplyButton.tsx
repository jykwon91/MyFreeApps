import type { ClassificationRule } from "@mybookkeeper/api-client/types/classification-rule/classification-rule";
import { LoadingButton } from "@platform/mobile";
import { PAYEE_RULE_PHONE_MESSAGES } from "../../constants/payeeRules";
import { useApplyRuleToPast } from "./useApplyRuleToPast";

/** Counts the past payments the rule would refile, asks, then files them. */
export default function VendorRuleApplyButton({ rule }: { rule: ClassificationRule }) {
  const applyToPast = useApplyRuleToPast();
  return (
    <LoadingButton isLoading={applyToPast.isBusy} loadingText={PAYEE_RULE_PHONE_MESSAGES.checking} onPress={() => applyToPast.offer(rule)} variant="secondary">
      {PAYEE_RULE_PHONE_MESSAGES.applyToPast}
    </LoadingButton>
  );
}
